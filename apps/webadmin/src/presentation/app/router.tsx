import { createBrowserRouter, Navigate, useLocation } from "react-router";
import { can } from "../../domain/access/permission";
import { AppLayout } from "../components/AppLayout";
import { RequirePermission } from "../components/RequirePermission";
import { ChangePasswordPage } from "../pages/account/ChangePasswordPage";
import { ApplicationsList } from "../pages/applications/ApplicationsList";
import { CategoriesList } from "../pages/categories/CategoriesList";
import { CategoryEditor } from "../pages/categories/CategoryEditor";
import { CollectionDetail } from "../pages/collections/CollectionDetail";
import { CollectionEditor } from "../pages/collections/CollectionEditor";
import { CollectionsList } from "../pages/collections/CollectionsList";
import { ColorList } from "../pages/color/ColorList";
import { CustomerDetail } from "../pages/customers/CustomerDetail";
import { CustomersList } from "../pages/customers/CustomersList";
import { Dashboard } from "../pages/dashboard/Dashboard";
import { Home } from "../pages/dashboard/Home";
import { PendingTasksPage } from "../pages/dashboard/PendingTasksPage";
import { DeliveriesPage } from "../pages/deliveries/DeliveriesPage";
import { DiscountsPage } from "../pages/discounts/DiscountsPage";
import { ForbiddenPage } from "../pages/errors/ForbiddenPage";
import { NotFoundPage } from "../pages/errors/NotFoundPage";
import { RouteErrorPage } from "../pages/errors/RouteErrorPage";
import { JobEditor } from "../pages/jobs/JobEditor";
import { JobReferencesPage } from "../pages/jobs/JobReferencesPage";
import { JobsList } from "../pages/jobs/JobsList";
import { SignInPage } from "../pages/login/SignInPage";
import { MarketplacesPage } from "../pages/marketplaces/MarketplacesPage";
import { MediaLibrary } from "../pages/media/MediaLibrary";
import { ContactMessages } from "../pages/messages/ContactMessages";
import { NewsletterPage } from "../pages/newsletter/NewsletterPage";
import { OrderDetail } from "../pages/orders/OrderDetail";
import { OrderSales } from "../pages/orders/OrderSales";
import { OrdersList } from "../pages/orders/OrdersList";
import { PagesPage } from "../pages/pages/PagesPage";
import { PlaceholderPage } from "../pages/placeholder/PlaceholderPage";
import { PointOfSalePage } from "../pages/pos/PointOfSalePage";
import { ProductDetail } from "../pages/products/ProductDetail";
import { ProductEditor } from "../pages/products/ProductEditor";
import { ProductsList } from "../pages/products/ProductsList";
import { PurchasingPage } from "../pages/purchasing/PurchasingPage";
import { UsersRolesPage } from "../pages/settings/users/UsersRolesPage";
import { StocksPage } from "../pages/stocks/StocksPage";
import { useSession } from "../stores/session.store";
import { GuestOnly, RequireAuth } from "./guards";

/** Bookmark lama `/login` diarahkan ke `/sign-in` (query `next` ikut dibawa). */
function LoginRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/sign-in${search}`} replace />;
}

/** Beranda: dashboard penuh untuk yang berhak, selain itu sapaan sederhana. */
function HomeRoute() {
  const permissions = useSession((state) => state.me?.permissions ?? []);
  return can(permissions, "dashboard.read") ? <Dashboard /> : <Home />;
}

/** Halaman yang modulnya belum dibangun (instruksi 11–16): placeholder persis backpanel lama. */
const PLACEHOLDER_ROUTES: { path: string; title: string }[] = [
  { path: "/settings/general", title: "General Settings" },
  { path: "/settings/payments", title: "Payment Settings" },
  { path: "/settings/integrations", title: "Integrations" },
  { path: "/settings/shipping", title: "Shipping & Returns" },
];

/**
 * `id` setiap route = pola route, dipakai page.view (bukan path berisi id).
 * Route modul ditambahkan di array `children` AppLayout seiring halaman dibuat.
 */
export const router = createBrowserRouter([
  {
    element: <GuestOnly />,
    errorElement: <RouteErrorPage />,
    children: [
      { id: "/sign-in", path: "/sign-in", element: <SignInPage /> },
      { id: "/login", path: "/login", element: <LoginRedirect /> },
    ],
  },
  {
    element: <RequireAuth />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <AppLayout />,
        children: [
          ...PLACEHOLDER_ROUTES.map(({ path, title }) => ({
            id: path,
            path,
            element: <PlaceholderPage title={title} />,
          })),
          {
            id: "/jobs",
            path: "/jobs",
            element: (
              <RequirePermission code="job.read">
                <JobsList />
              </RequirePermission>
            ),
          },
          {
            id: "/jobs/references",
            path: "/jobs/references",
            element: (
              <RequirePermission code="department.read">
                <JobReferencesPage />
              </RequirePermission>
            ),
          },
          {
            id: "/jobs/references/:tab",
            path: "/jobs/references/:tab",
            element: (
              <RequirePermission code="department.read">
                <JobReferencesPage />
              </RequirePermission>
            ),
          },
          {
            id: "/jobs/new",
            path: "/jobs/new",
            element: (
              <RequirePermission code="job.create">
                <JobEditor />
              </RequirePermission>
            ),
          },
          {
            id: "/jobs/:id/edit",
            path: "/jobs/:id/edit",
            element: (
              <RequirePermission code="job.update">
                <JobEditor />
              </RequirePermission>
            ),
          },
          {
            id: "/applications",
            path: "/applications",
            element: (
              <RequirePermission code="applicant.read">
                <ApplicationsList />
              </RequirePermission>
            ),
          },
          {
            id: "/messages",
            path: "/messages",
            element: (
              <RequirePermission code="inquiry.read">
                <ContactMessages />
              </RequirePermission>
            ),
          },
          {
            id: "/messages/:id",
            path: "/messages/:id",
            element: (
              <RequirePermission code="inquiry.read">
                <ContactMessages />
              </RequirePermission>
            ),
          },
          {
            id: "/newsletter",
            path: "/newsletter",
            element: (
              <RequirePermission code="newsletter.read">
                <NewsletterPage />
              </RequirePermission>
            ),
          },
          {
            id: "/pages",
            path: "/pages",
            element: (
              <RequirePermission code="page.read">
                <PagesPage />
              </RequirePermission>
            ),
          },
          {
            id: "/pages/:section",
            path: "/pages/:section",
            element: (
              <RequirePermission code="page.read">
                <PagesPage />
              </RequirePermission>
            ),
          },
          {
            id: "/pages/:section/:sectionKey",
            path: "/pages/:section/:sectionKey",
            element: (
              <RequirePermission code="page.read">
                <PagesPage />
              </RequirePermission>
            ),
          },
          {
            id: "/media",
            path: "/media",
            element: (
              <RequirePermission code="media.read">
                <MediaLibrary />
              </RequirePermission>
            ),
          },
          {
            id: "/categories",
            path: "/categories",
            element: (
              <RequirePermission code="category.read">
                <CategoriesList />
              </RequirePermission>
            ),
          },
          {
            id: "/categories/new",
            path: "/categories/new",
            element: (
              <RequirePermission code="category.create">
                <CategoryEditor />
              </RequirePermission>
            ),
          },
          {
            id: "/categories/:id/edit",
            path: "/categories/:id/edit",
            element: (
              <RequirePermission code="category.update">
                <CategoryEditor />
              </RequirePermission>
            ),
          },
          {
            id: "/color",
            path: "/color",
            element: (
              <RequirePermission code="color.read">
                <ColorList />
              </RequirePermission>
            ),
          },
          { id: "/colors", path: "/colors", element: <Navigate to="/color" replace /> },
          {
            id: "/products",
            path: "/products",
            element: (
              <RequirePermission code="product.read">
                <ProductsList />
              </RequirePermission>
            ),
          },
          {
            id: "/products/new",
            path: "/products/new",
            element: (
              <RequirePermission code="product.create">
                <ProductEditor />
              </RequirePermission>
            ),
          },
          {
            id: "/products/:id",
            path: "/products/:id",
            element: (
              <RequirePermission code="product.read">
                <ProductDetail />
              </RequirePermission>
            ),
          },
          {
            id: "/products/:id/edit",
            path: "/products/:id/edit",
            element: (
              <RequirePermission code="product.update">
                <ProductEditor />
              </RequirePermission>
            ),
          },
          {
            id: "/collections",
            path: "/collections",
            element: (
              <RequirePermission code="collection.read">
                <CollectionsList />
              </RequirePermission>
            ),
          },
          {
            id: "/collections/new",
            path: "/collections/new",
            element: (
              <RequirePermission code="collection.create">
                <CollectionEditor />
              </RequirePermission>
            ),
          },
          {
            id: "/collections/:id",
            path: "/collections/:id",
            element: (
              <RequirePermission code="collection.read">
                <CollectionDetail />
              </RequirePermission>
            ),
          },
          {
            id: "/collections/:id/edit",
            path: "/collections/:id/edit",
            element: (
              <RequirePermission code="collection.update">
                <CollectionEditor />
              </RequirePermission>
            ),
          },
          {
            id: "/pos",
            path: "/pos",
            element: (
              <RequirePermission code="pos.create">
                <PointOfSalePage />
              </RequirePermission>
            ),
          },
          {
            id: "/deliveries",
            path: "/deliveries",
            element: (
              <RequirePermission code="delivery.read">
                <DeliveriesPage />
              </RequirePermission>
            ),
          },
          {
            id: "/marketplaces",
            path: "/marketplaces",
            element: (
              <RequirePermission code="marketplace.read">
                <MarketplacesPage />
              </RequirePermission>
            ),
          },
          {
            id: "/stocks",
            path: "/stocks",
            element: (
              <RequirePermission code="stock.read">
                <StocksPage />
              </RequirePermission>
            ),
          },
          {
            id: "/purchasing",
            path: "/purchasing",
            element: (
              <RequirePermission code="purchase_order.read">
                <PurchasingPage />
              </RequirePermission>
            ),
          },
          {
            id: "/purchasing/:tab",
            path: "/purchasing/:tab",
            element: (
              <RequirePermission code="purchase_order.read">
                <PurchasingPage />
              </RequirePermission>
            ),
          },
          {
            id: "/customers",
            path: "/customers",
            element: (
              <RequirePermission code="customer.read">
                <CustomersList />
              </RequirePermission>
            ),
          },
          {
            id: "/customers/:id",
            path: "/customers/:id",
            element: (
              <RequirePermission code="customer.read">
                <CustomerDetail />
              </RequirePermission>
            ),
          },
          {
            id: "/discounts",
            path: "/discounts",
            element: (
              <RequirePermission code="discount.read">
                <DiscountsPage />
              </RequirePermission>
            ),
          },
          {
            id: "/orders",
            path: "/orders",
            element: (
              <RequirePermission code="order.read">
                <OrdersList />
              </RequirePermission>
            ),
          },
          {
            id: "/order-sales",
            path: "/order-sales",
            element: (
              <RequirePermission code="order.create">
                <OrderSales />
              </RequirePermission>
            ),
          },
          {
            id: "/orders/:id",
            path: "/orders/:id",
            element: (
              <RequirePermission code="order.read">
                <OrderDetail />
              </RequirePermission>
            ),
          },
          {
            id: "/",
            path: "/",
            element: <HomeRoute />,
          },
          {
            id: "/pending-tasks",
            path: "/pending-tasks",
            element: (
              <RequirePermission code="dashboard.read">
                <PendingTasksPage />
              </RequirePermission>
            ),
          },
          {
            id: "/settings/users",
            path: "/settings/users",
            element: (
              <RequirePermission code="administrator.read">
                <UsersRolesPage />
              </RequirePermission>
            ),
          },
          {
            id: "/settings/users/:tab",
            path: "/settings/users/:tab",
            element: (
              <RequirePermission code="administrator.read">
                <UsersRolesPage />
              </RequirePermission>
            ),
          },
          {
            id: "/settings/roles",
            path: "/settings/roles",
            element: <Navigate to="/settings/users/roles" replace />,
          },
          {
            id: "/settings/administrators",
            path: "/settings/administrators",
            element: <Navigate to="/settings/users" replace />,
          },
          { id: "/account/password", path: "/account/password", element: <ChangePasswordPage /> },
          { id: "/forbidden", path: "/forbidden", element: <ForbiddenPage /> },
          { id: "*", path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
