import { createTheme, Modal } from "@mantine/core";

// Disalin dari backpanel lama (app.tsx).
export const theme = createTheme({
  components: {
    // Default Mantine (~200ms, transisi "pop") terasa lambat dan membuat konten modal sempat terlihat
    // "nyangkut" di state lama. Disamakan untuk SEMUA modal, termasuk confirm modal dari ModalsProvider.
    Modal: Modal.extend({
      defaultProps: {
        transitionProps: { transition: "fade", duration: 120 },
      },
    }),
  },
  fontFamily: "DM Sans, sans-serif",
  headings: { fontFamily: "DM Sans, sans-serif" },
});
