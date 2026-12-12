import {
  Badge,
  Button,
  Card,
  Center,
  Container,
  Grid,
  Group,
  Loader,
  Stack,
  Table,
  Text,
} from "@mantine/core";
import { IconArrowLeft, IconPencil } from "@tabler/icons-react";
import { useNavigate, useParams } from "react-router";
import { summarizeVariants } from "@/domain/catalog/variant-summary";
import { gramsToKg } from "@/domain/catalog/weight";
import { PageHeader } from "@/presentation/components/PageHeader";
import { IfCan } from "@/presentation/components/RequirePermission";
import { StatusBadge } from "@/presentation/components/StatusBadge";
import { useColors } from "@/presentation/hooks/colors";
import { useProduct } from "@/presentation/hooks/products";
import { usePageTitle } from "@/presentation/hooks/usePageTitle";
import { errorMessage } from "@/presentation/lib/error-message";
import { formatCurrency, formatCurrencyRange } from "./format";

export function ProductDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  usePageTitle("Product Detail");

  const { data: product, isLoading, isError, error } = useProduct(id);

  // Response varian hanya membawa nama warna — label "Warna - Finish" diambil dari
  // daftar color lalu dipetakan di render.
  const colorsQuery = useColors({ page: 1, limit: 100 });
  // Label "Warna - Finish", sama dengan dropdown varian di editor.
  const colorNameById = new Map(
    (colorsQuery.data?.data ?? []).map((c) => [
      c.id,
      c.finish ? `${c.name} - ${c.finish.name}` : c.name,
    ]),
  );

  if (isLoading) {
    return (
      <Container size="xl">
        <Center py="xl">
          <Loader />
        </Center>
      </Container>
    );
  }

  // Termasuk `400 product not found` (error.code NOT_FOUND).
  if (isError || !product) {
    return (
      <Container size="xl">
        <PageHeader
          title="Product Not Found"
          actions={
            <Button
              variant="default"
              leftSection={<IconArrowLeft size={16} />}
              onClick={() => navigate("/products")}
            >
              Back to Products
            </Button>
          }
        />
        <Card withBorder>
          <Text c="dimmed" ta="center" py="xl">
            {isError ? errorMessage(error) : "The product you're looking for doesn't exist."}
          </Text>
        </Card>
      </Container>
    );
  }

  const summary = summarizeVariants(product.variants);

  return (
    <Container size="xl">
      <PageHeader
        title={product.name}
        actions={
          <Group gap="sm">
            <Button
              variant="default"
              leftSection={<IconArrowLeft size={16} />}
              onClick={() => navigate("/products")}
            >
              Back
            </Button>
            <IfCan code="product.update">
              <Button
                leftSection={<IconPencil size={16} />}
                onClick={() => navigate(`/products/${product.id}/edit`)}
              >
                Edit
              </Button>
            </IfCan>
          </Group>
        }
      />

      <Grid gap="md">
        {/* Main Content */}
        <Grid.Col span={{ base: 12, md: 8 }}>
          <Stack gap="md">
            {/* Basic Info */}
            <Card withBorder>
              <Card.Section inheritPadding py="md" pb="lg">
                <Text fw={600}>Product Information</Text>
              </Card.Section>
              <Card.Section inheritPadding pb="md">
                <Grid gap="md">
                  <Grid.Col span={{ base: 12, sm: 6 }}>
                    <div>
                      <Text size="sm" c="dimmed">
                        Product Name
                      </Text>
                      <Text fw={500}>{product.name}</Text>
                    </div>
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 6 }}>
                    <div>
                      <Text size="sm" c="dimmed">
                        SKU
                      </Text>
                      <Text fw={500}>{product.baseSku}</Text>
                    </div>
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 6 }}>
                    <div>
                      <Text size="sm" c="dimmed">
                        Category
                      </Text>
                      <Text fw={500}>{product.category.name}</Text>
                    </div>
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 6 }}>
                    <div>
                      <Text size="sm" c="dimmed">
                        Status
                      </Text>
                      <StatusBadge status={product.status} />
                    </div>
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 6 }}>
                    <div>
                      <Text size="sm" c="dimmed">
                        Low Stock Alert
                      </Text>
                      <Text fw={500}>{product.minStockAlert}</Text>
                    </div>
                  </Grid.Col>
                  {product.description && (
                    <Grid.Col span={12}>
                      <div>
                        <Text size="sm" c="dimmed">
                          Description
                        </Text>
                        <Text fw={500}>{product.description}</Text>
                      </div>
                    </Grid.Col>
                  )}
                </Grid>
              </Card.Section>
            </Card>

            {/* Pricing & Inventory — diringkas dari seluruh varian (rincian di tabel Variants). */}
            <Card withBorder>
              <Card.Section inheritPadding py="md" pb="lg">
                <Text fw={600}>Pricing & Inventory</Text>
              </Card.Section>
              <Card.Section inheritPadding pb="md">
                <Grid gap="md">
                  <Grid.Col span={{ base: 12, sm: 6 }}>
                    <div>
                      <Text size="sm" c="dimmed">
                        Price
                      </Text>
                      <Text fw={500}>{formatCurrencyRange(summary.price)}</Text>
                    </div>
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 6 }}>
                    <div>
                      <Text size="sm" c="dimmed">
                        Cost
                      </Text>
                      <Text fw={500}>{formatCurrencyRange(summary.cost)}</Text>
                    </div>
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 6 }}>
                    <div>
                      <Text size="sm" c="dimmed">
                        Margin
                      </Text>
                      <Text fw={500}>
                        {summary.marginPercent === null ? "—" : `${summary.marginPercent}%`}
                      </Text>
                    </div>
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 6 }}>
                    <div>
                      <Text size="sm" c="dimmed">
                        Stock
                      </Text>
                      <Badge color="gray" variant="light">
                        {summary.stock}
                      </Badge>
                    </div>
                  </Grid.Col>
                </Grid>
              </Card.Section>
            </Card>

            {/* Variants */}
            {product.variants.length > 0 && (
              <Card withBorder>
                <Card.Section inheritPadding py="md" pb="lg">
                  <Text fw={600}>Product Variants</Text>
                </Card.Section>
                <Card.Section inheritPadding pb="md">
                  <Table striped>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Color/Finish</Table.Th>
                        <Table.Th>SKU</Table.Th>
                        <Table.Th>Price</Table.Th>
                        <Table.Th>Stock</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {product.variants.map((variant) => (
                        <Table.Tr key={variant.id}>
                          <Table.Td>
                            {(variant.color && colorNameById.get(variant.color.id)) ??
                              variant.color?.name ??
                              "—"}
                          </Table.Td>
                          <Table.Td>{variant.sku}</Table.Td>
                          <Table.Td>{formatCurrency(variant.price)}</Table.Td>
                          <Table.Td>
                            <Badge color="gray" variant="light">
                              {variant.stock}
                            </Badge>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Card.Section>
              </Card>
            )}

            {/* Materials & Care */}
            {(product.materials || product.careInstructions.length > 0) && (
              <Card withBorder>
                <Card.Section inheritPadding py="md" pb="lg">
                  <Text fw={600}>Materials & Care</Text>
                </Card.Section>
                <Card.Section inheritPadding pb="md">
                  <Stack gap="md">
                    {product.materials && (
                      <div>
                        <Text size="sm" c="dimmed" mb="xs">
                          Material Information
                        </Text>
                        <Text fw={500}>{product.materials}</Text>
                      </div>
                    )}
                    {product.careInstructions.length > 0 && (
                      <div>
                        <Text size="sm" c="dimmed" mb="xs">
                          Care Instructions
                        </Text>
                        <Group gap="xs">
                          {product.careInstructions.map((care) => (
                            <Badge key={care.id} variant="light">
                              {care.instruction}
                            </Badge>
                          ))}
                        </Group>
                      </div>
                    )}
                  </Stack>
                </Card.Section>
              </Card>
            )}

            {/* Dimensions */}
            <Card withBorder>
              <Card.Section inheritPadding py="md" pb="lg">
                <Text fw={600}>Dimensions</Text>
              </Card.Section>
              <Card.Section inheritPadding pb="md">
                <Stack gap="md">
                  <div>
                    <Text size="sm" fw={500} mb="xs">
                      Product Dimension
                    </Text>
                    <Grid gap="md">
                      <Grid.Col span={{ base: 6, sm: 3 }}>
                        <Text size="xs" c="dimmed">
                          Width
                        </Text>
                        <Text fw={500}>{product.widthCm ?? "—"} cm</Text>
                      </Grid.Col>
                      <Grid.Col span={{ base: 6, sm: 3 }}>
                        <Text size="xs" c="dimmed">
                          Depth
                        </Text>
                        <Text fw={500}>{product.depthCm ?? "—"} cm</Text>
                      </Grid.Col>
                      <Grid.Col span={{ base: 6, sm: 3 }}>
                        <Text size="xs" c="dimmed">
                          Height
                        </Text>
                        <Text fw={500}>{product.heightCm ?? "—"} cm</Text>
                      </Grid.Col>
                      <Grid.Col span={{ base: 6, sm: 3 }}>
                        <Text size="xs" c="dimmed">
                          Weight
                        </Text>
                        <Text fw={500}>{gramsToKg(product.weightGrams)} kg</Text>
                      </Grid.Col>
                    </Grid>
                  </div>
                  <div>
                    <Text size="sm" fw={500} mb="xs">
                      Box Dimension
                    </Text>
                    <Grid gap="md">
                      <Grid.Col span={{ base: 6, sm: 3 }}>
                        <Text size="xs" c="dimmed">
                          Box Width
                        </Text>
                        <Text fw={500}>{product.boxDimension.widthCm ?? "—"} cm</Text>
                      </Grid.Col>
                      <Grid.Col span={{ base: 6, sm: 3 }}>
                        <Text size="xs" c="dimmed">
                          Box Depth
                        </Text>
                        <Text fw={500}>{product.boxDimension.depthCm ?? "—"} cm</Text>
                      </Grid.Col>
                      <Grid.Col span={{ base: 6, sm: 3 }}>
                        <Text size="xs" c="dimmed">
                          Box Height
                        </Text>
                        <Text fw={500}>{product.boxDimension.heightCm ?? "—"} cm</Text>
                      </Grid.Col>
                      <Grid.Col span={{ base: 6, sm: 3 }}>
                        <Text size="xs" c="dimmed">
                          Box Weight
                        </Text>
                        <Text fw={500}>
                          {product.boxDimension.weightGrams === null
                            ? "—"
                            : gramsToKg(product.boxDimension.weightGrams)}{" "}
                          kg
                        </Text>
                      </Grid.Col>
                    </Grid>
                  </div>
                </Stack>
              </Card.Section>
            </Card>
          </Stack>
        </Grid.Col>

        {/* Sidebar */}
        <Grid.Col span={{ base: 12, md: 4 }}>
          <Stack gap="md">
            {/* Media Gallery */}
            {product.media.length > 0 && (
              <Card withBorder>
                <Card.Section inheritPadding py="md" pb="lg">
                  <Text fw={600} size="sm">
                    Media
                  </Text>
                </Card.Section>
                <Card.Section inheritPadding pb="md">
                  <Stack gap="md">
                    {product.media.map((file) => (
                      <img
                        key={file.id}
                        src={file.url}
                        alt={file.altText ?? file.name}
                        style={{ width: "100%", borderRadius: "8px" }}
                      />
                    ))}
                  </Stack>
                </Card.Section>
              </Card>
            )}
          </Stack>
        </Grid.Col>
      </Grid>
    </Container>
  );
}
