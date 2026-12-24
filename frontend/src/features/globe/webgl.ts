/*
 * Preverjanje, ali brskalnik zmore WebGL. Brez tega bi se <Canvas> ob zagonu sesul in s seboj
 * podrl celo aplikacijo; tako pa namesto globusa pokazemo tiho obvestilo.
 */

let cachedResult: boolean | null = null;

export function isWebGLAvailable(): boolean {
  if (cachedResult !== null) {
    return cachedResult;
  }
  try {
    const canvas = document.createElement("canvas");
    // getContext v jsdom ni implementiran in vrze napako ali vrne null; oboje pomeni "ni WebGL".
    const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    cachedResult = context !== null;
    // Testni kontekst takoj sprostimo, ker brskalniki dovolijo le omejeno stevilo hkratnih kontekstov.
    if (context !== null) {
      context.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    cachedResult = false;
  }
  return cachedResult;
}
