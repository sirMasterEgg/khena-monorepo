import type { VariantSearchItemDto } from "@khena/shared";
import {
  ActionIcon,
  Anchor,
  Breadcrumbs,
  Button,
  Card,
  Center,
  Container,
  Divider,
  Grid,
  Group,
  Loader,
  ScrollArea,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import {
  IconChevronRight,
  IconSearch,
  IconShoppingCart,
  IconShoppingCartOff,
  IconUserPlus,
  IconX,
} from "@tabler/icons-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { PageHeader } from "@/presentation/components/PageHeader";
import { useCreatePosOrder, usePosVariants } from "@/presentation/hooks/order-channels";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { errorMessage } from "@/presentation/lib/error-message";
import { notify } from "@/presentation/lib/notify";
import { CustomerAvatar } from "@/presentation/pages/customers/CustomerAvatar";
import { CustomerPickerModal } from "@/presentation/pages/customers/CustomerPickerModal";
import type { PickedCustomer } from "@/presentation/pages/customers/pickedCustomer";
import { SegmentBadge } from "@/presentation/pages/customers/SegmentBadge";
import { CartItemRow } from "./CartItemRow";
import { formatCurrency } from "./format";
import { ProductCard } from "./ProductCard";
import type { CartItem, CompletedSale, PaymentMethod } from "./posTypes";
import { openReceiptModal } from "./ReceiptModal";
import { TakePaymentModal } from "./TakePaymentModal";

export function PointOfSalePage() {
  usePageTitle("Point of Sale");
  const navigate = useNavigate();

  const [cart, setCart] = useState<CartItem[]>([]);
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebouncedValue(search, 300);
  const [pickerOpened, setPickerOpened] = useState(false);
  const [paymentOpened, setPaymentOpened] = useState(false);

  // ----- Katalog varian (paginasi "Load more") -----

  // Backend mencari nama produk atau SKU, maks 20 hasil (tanpa paginasi dan tanpa filter kategori).
  const variantsQuery = usePosVariants(debouncedSearch);
  const variants = variantsQuery.data ?? [];

  // Nilai turunan keranjang.
  const itemCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const total = cart.reduce((sum, item) => sum + item.variant.price * item.qty, 0);

  /** Qty varian tertentu yang sudah ada di keranjang (untuk badge kartu). */
  const qtyInCart = (variantId: string) =>
    cart.find((item) => item.variant.variantId === variantId)?.qty ?? 0;

  // ----- Handler keranjang -----

  const addToCart = (variant: VariantSearchItemDto) => {
    if (variant.stock === 0) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.variant.variantId === variant.variantId);
      if (existing) {
        // Jangan melebihi stok tersedia.
        if (existing.qty >= variant.stock) return prev;
        return prev.map((item) =>
          item.variant.variantId === variant.variantId ? { ...item, qty: item.qty + 1 } : item,
        );
      }
      return [...prev, { variant, qty: 1 }];
    });
  };

  const incQty = (variantId: string) => {
    setCart((prev) =>
      prev.map((item) =>
        item.variant.variantId === variantId && item.qty < item.variant.stock
          ? { ...item, qty: item.qty + 1 }
          : item,
      ),
    );
  };

  const decQty = (variantId: string) => {
    setCart((prev) =>
      prev.flatMap((item) => {
        if (item.variant.variantId !== variantId) return [item];
        // Qty turun ke 0 → hapus item.
        return item.qty <= 1 ? [] : [{ ...item, qty: item.qty - 1 }];
      }),
    );
  };

  const removeItem = (variantId: string) => {
    setCart((prev) => prev.filter((item) => item.variant.variantId !== variantId));
  };

  const clearCart = () => setCart([]);

  // ----- Proses pembayaran -----

  // Katalog di-refresh oleh hook (stok berubah, atau "insufficient stock" berarti stok basi).
  const createSale = useCreatePosOrder();
  const checkoutMutation = {
    isPending: createSale.isPending,
    mutate: (method: PaymentMethod) =>
      createSale.mutate(
        {
          customerId: customer?.id,
          method,
          items: cart.map((item) => ({
            sku: item.variant.sku,
            quantity: item.qty,
          })),
        },
        {
          onSuccess: (order) => {
            const customerName = customer?.name ?? null;
            notify.success(order.invoiceNumber, "Sale completed");
            setCart([]);
            setCustomer(null);
            setPaymentOpened(false);
            const sale: CompletedSale = { order, customerName };
            openReceiptModal(sale);
          },
          onError: (error) => notify.error(errorMessage(error)),
        },
      ),
  };

  const handleCharge = () => {
    if (cart.length === 0) return;
    setPaymentOpened(true);
  };

  return (
    <Container size="xl">
      <Breadcrumbs mb="xs" separator="›">
        <Anchor size="sm" c="dimmed" onClick={() => navigate("/pos")}>
          Point of Sale
        </Anchor>
      </Breadcrumbs>

      <PageHeader
        title="Point of Sale"
        subtitle="Ring up a sale, pick a customer, and take payment"
      />

      <Grid gap="md">
        {/* Kolom kiri: katalog produk */}
        <Grid.Col span={{ base: 12, md: 8 }}>
          <Group mb="md" gap="sm">
            <TextInput
              flex={1}
              leftSection={<IconSearch size={16} />}
              placeholder="Search product"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
            />
          </Group>

          {variantsQuery.isLoading ? (
            <Center py={80}>
              <Loader />
            </Center>
          ) : variantsQuery.isError ? (
            <Text c="red" ta="center" py={80}>
              {errorMessage(variantsQuery.error)}
            </Text>
          ) : variants.length > 0 ? (
            <>
              <SimpleGrid cols={{ base: 2, sm: 3, lg: 4 }} spacing="sm">
                {variants.map((variant) => (
                  <ProductCard
                    key={variant.variantId}
                    variant={variant}
                    qtyInCart={qtyInCart(variant.variantId)}
                    onAdd={() => addToCart(variant)}
                  />
                ))}
              </SimpleGrid>
            </>
          ) : (
            <Center py={80}>
              <Stack align="center" gap="sm">
                <IconSearch size={36} color="var(--mantine-color-gray-5)" />
                <Text c="dimmed">No products found</Text>
              </Stack>
            </Center>
          )}
        </Grid.Col>

        {/* Kolom kanan: keranjang */}
        <Grid.Col span={{ base: 12, md: 4 }}>
          <Card withBorder padding="md">
            <Stack gap="md">
              {/* A. Blok customer */}
              {customer ? (
                <Group gap="sm" wrap="nowrap">
                  <CustomerAvatar name={customer.name} />
                  <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
                    <Text size="sm" fw={500} lineClamp={1}>
                      {customer.name}
                    </Text>
                    <Group gap="xs">
                      {customer.segment && <SegmentBadge segment={customer.segment} />}
                      {customer.phone && (
                        <Text size="xs" c="dimmed">
                          {customer.phone}
                        </Text>
                      )}
                    </Group>
                  </Stack>
                  <ActionIcon variant="subtle" color="gray" onClick={() => setCustomer(null)}>
                    <IconX size={16} />
                  </ActionIcon>
                </Group>
              ) : (
                <Button
                  type="button"
                  variant="default"
                  fullWidth
                  justify="space-between"
                  leftSection={<IconUserPlus size={16} />}
                  rightSection={<IconChevronRight size={16} />}
                  onClick={() => setPickerOpened(true)}
                >
                  Add a customer
                </Button>
              )}

              <Divider />

              {/* B. Daftar item */}
              {cart.length > 0 ? (
                <ScrollArea.Autosize mah={360}>
                  <Stack gap="sm">
                    {cart.map((item) => (
                      <CartItemRow
                        key={item.variant.variantId}
                        item={item}
                        onInc={() => incQty(item.variant.variantId)}
                        onDec={() => decQty(item.variant.variantId)}
                        onRemove={() => removeItem(item.variant.variantId)}
                      />
                    ))}
                  </Stack>
                </ScrollArea.Autosize>
              ) : (
                <Center py="xl">
                  <Stack align="center" gap="sm">
                    <IconShoppingCart size={36} color="var(--mantine-color-gray-5)" />
                    <Text c="dimmed">Cart is empty</Text>
                  </Stack>
                </Center>
              )}

              <Divider />

              {/* C. Ringkasan */}
              <Stack gap="xs">
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">
                    Items
                  </Text>
                  <Text size="sm">{itemCount}</Text>
                </Group>
                <Group justify="space-between">
                  <Text fw={500}>Total</Text>
                  <Text fw={700}>{formatCurrency(total)}</Text>
                </Group>

                <Button
                  type="button"
                  fullWidth
                  size="lg"
                  disabled={cart.length === 0 || checkoutMutation.isPending}
                  onClick={handleCharge}
                >
                  Charge {formatCurrency(total)}
                </Button>
                <Button
                  type="button"
                  variant="subtle"
                  color="gray"
                  fullWidth
                  leftSection={<IconShoppingCartOff size={16} />}
                  disabled={cart.length === 0}
                  onClick={clearCart}
                >
                  Clear cart
                </Button>
              </Stack>
            </Stack>
          </Card>
        </Grid.Col>
      </Grid>

      <CustomerPickerModal
        opened={pickerOpened}
        onClose={() => setPickerOpened(false)}
        onSelect={setCustomer}
      />

      <TakePaymentModal
        opened={paymentOpened}
        onClose={() => setPaymentOpened(false)}
        total={total}
        itemCount={itemCount}
        customerName={customer?.name ?? null}
        loading={checkoutMutation.isPending}
        onPaid={(method) => checkoutMutation.mutate(method)}
      />
    </Container>
  );
}
