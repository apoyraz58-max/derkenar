/** esbuild metin yükleyicisi: stil ve yerel ayar dosyaları metin olarak içe aktarılır. */
declare module "*.csl" {
  const text: string;
  export default text;
}
declare module "*.xml" {
  const text: string;
  export default text;
}
