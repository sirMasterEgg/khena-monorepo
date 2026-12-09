import { createBrowserRouter } from "react-router";
import { AppLayout } from "../components/AppLayout";
import { RequirePermission } from "../components/RequirePermission";
import { ChangePasswordPage } from "../pages/account/ChangePasswordPage";
import { CategoriesPage } from "../pages/categories/CategoriesPage";
import { ColorsPage } from "../pages/colors/ColorsPage";
import { ForbiddenPage } from "../pages/errors/ForbiddenPage";
import { NotFoundPage } from "../pages/errors/NotFoundPage";
import { RouteErrorPage } from "../pages/errors/RouteErrorPage";
import { HomePage } from "../pages/home/HomePage";
import { LoginPage } from "../pages/login/LoginPage";
import { OrderDetailPage } from "../pages/orders/OrderDetailPage";
import { OrdersPage } from "../pages/orders/OrdersPage";
import { ProductDetailPage } from "../pages/products/ProductDetailPage";
import { ProductFormPage } from "../pages/products/ProductFormPage";
import { ProductsPage } from "../pages/products/ProductsPage";
import { AdministratorsPage } from "../pages/settings/AdministratorsPage";
import { RolesPage } from "../pages/settings/RolesPage";
import { GuestOnly, RequireAuth } from "./guards";

/**
 * `id` setiap route = pola route, dipakai page.view (bukan path berisi id).
 * Route modul ditambahkan di array `children` AppLayout seiring halaman dibuat.
 */
export const router = createBrowserRouter([
  {
    element: <GuestOnly />,
    errorElement: <RouteErrorPage />,
    children: [{ id: "/login", path: "/login", element: <LoginPage /> }],
  },
  {
    element: <RequireAuth />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { id: "/", path: "/", element: <HomePage /> },
          {
            id: "/categories",
            path: "/categories",
            element: (
              <RequirePermission code="category.read">
                <CategoriesPage />
              </RequirePermission>
            ),
          },
          {
            id: "/colors",
            path: "/colors",
            element: (
              <RequirePermission code="color.read">
                <ColorsPage />
              </RequirePermission>
            ),
          },
          {
            id: "/products",
            path: "/products",
            element: (
              <RequirePermission code="product.read">
                <ProductsPage />
              </RequirePermission>
            ),
          },
          {
            id: "/products/new",
            path: "/products/new",
            element: (
              <RequirePermission code="product.create">
                <ProductFormPage />
              </RequirePermission>
            ),
          },
          {
            id: "/products/:id",
            path: "/products/:id",
            element: (
              <RequirePermission code="product.read">
                <ProductDetailPage />
              </RequirePermission>
            ),
          },
          {
            id: "/orders",
            path: "/orders",
            element: (
              <RequirePermission code="order.read">
                <OrdersPage />
              </RequirePermission>
            ),
          },
          {
            id: "/orders/:id",
            path: "/orders/:id",
            element: (
              <RequirePermission code="order.read">
                <OrderDetailPage />
              </RequirePermission>
            ),
          },
          {
            id: "/settings/roles",
            path: "/settings/roles",
            element: (
              <RequirePermission code="role.read">
                <RolesPage />
              </RequirePermission>
            ),
          },
          {
            id: "/settings/administrators",
            path: "/settings/administrators",
            element: (
              <RequirePermission code="administrator.read">
                <AdministratorsPage />
              </RequirePermission>
            ),
          },
          { id: "/account/password", path: "/account/password", element: <ChangePasswordPage /> },
          { id: "/forbidden", path: "/forbidden", element: <ForbiddenPage /> },
          { id: "*", path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
