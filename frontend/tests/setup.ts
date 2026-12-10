import '@testing-library/jest-dom/vitest';

// jsdom does not implement window.scrollTo; MainLayout scrolls to the top on every navigation (BPA-148).
window.scrollTo = () => {};
