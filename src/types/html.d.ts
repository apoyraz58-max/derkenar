/** esbuild's text loader: an .html file imported as its source text (Vefeyât tab). */
declare module "*.html" {
  const text: string;
  export default text;
}
