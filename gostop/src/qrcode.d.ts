declare module 'qrcode' {
  interface ToDataUrlOptions {
    margin?: number;
    width?: number;
    color?: { dark?: string; light?: string };
  }
  function toDataURL(text: string, options?: ToDataUrlOptions): Promise<string>;
  export default { toDataURL };
}
