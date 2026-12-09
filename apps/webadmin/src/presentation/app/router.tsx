import { createBrowserRouter } from "react-router";
import { AppLayout } from "../components/AppLayout";
import { RequirePermission } from "../components/RequirePermission";
import { CategoriesPage } from "../pages/categories/CategoriesPage";
import { ForbiddenPage } from "../pages/errors/ForbiddenPage";
import { NotFoundPage } from "../pages/errors/NotFoundPage";
import { RouteErrorPage } from "../pages/errors/RouteErrorPage";
import { HomePage } from "../pages/home/HomePage";
import { LoginPage } from "../pages/login/LoginPage";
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
          { id: "/forbidden", path: "/forbidden", element: <ForbiddenPage /> },
          { id: "*", path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
