export default (window as unknown as { katex: { renderToString(t: string, o?: object): string } }).katex;
