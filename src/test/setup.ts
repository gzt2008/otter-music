import "@testing-library/jest-dom";

// Provide window.matchMedia for jsdom (used by useIsMobile hook)
if (!window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });

  // Provide URL.createObjectURL / revokeObjectURL for jsdom 28 (not implemented)
  if (!URL.createObjectURL) {
    URL.createObjectURL = () =>
      "blob:mock-" + Math.random().toString(36).slice(2);
    URL.revokeObjectURL = () => {};
  }
}
