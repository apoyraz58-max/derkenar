/**
 * Word'ün "seçim değişti" olayı için tek kayıt. Künye ve gömülü Vefeyât aynı pencerede çalışır;
 * Office.js bir olaya ikinci işleyiciyi yalnız işlev adı farklıysa ekler, adsız iki işleyiciden
 * ikincisi sessizce reddedilir. Bu yüzden Word'e tek bir adlı işleyici kaydedilir ve bildirim
 * buradan bütün dinleyicilere dağıtılır. Bağımsız Vefeyât'ta da aynı yol kullanılır.
 */
type Hub = { listeners: (() => void)[] };
const KEY = "__kunyeSelectionHub";

export function onSelectionChanged(listener: () => void): void {
  const g = globalThis as { [KEY]?: Hub };
  let hub = g[KEY];
  if (!hub) {
    const created: Hub = (hub = g[KEY] = { listeners: [] });
    const kunyeSelectionChanged = (): void => {
      for (const l of [...created.listeners]) {
        try {
          l();
        } catch (error) {
          console.error(error);
        }
      }
    };
    Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, kunyeSelectionChanged, (result) => {
      if (result.status !== Office.AsyncResultStatus.Succeeded) console.error("Seçim olayı kaydedilemedi:", result.error?.message);
    });
  }
  hub.listeners.push(listener);
}
