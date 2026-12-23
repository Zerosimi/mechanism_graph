// Vite's `?raw` suffix imports a file's text as a string (used for mechanism files).
declare module '*?raw' {
  const content: string;
  export default content;
}
