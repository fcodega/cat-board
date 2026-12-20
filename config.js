/*
 * Cat Climbing — configurazione.
 * È l'unico file da modificare per collegare il backend e cambiare la foto del pannello.
 */
self.CATBOARD_CONFIG = {
  // URL della Web App di Google Apps Script (finisce con /exec). Vedi README, passo 4.
  API_URL: 'https://script.google.com/macros/s/AKfycbx_W6CeA0RX2N4qVjIf1G98pp4QzoVhjCSwMr1CiwTnj9QW2z_zEyzwoHHLVIRqhHcftQ/exec',

  // Foto del pannello (meglio WebP, 200-300 KB). Per cambiarla: metti il nuovo file in img/
  // e scrivi qui il suo nome. Dopo il cambio foto l'admin deve usare "Azzera mappatura"
  // e rimappare le prese, perché le loro posizioni sono riferite alla foto.
  FOTO_PANNELLO: 'img/pannello-segnaposto.webp',

  // Raggio dei cerchi intorno alle prese, in percentuale della larghezza della foto.
  RAGGIO_PRESA: 2.6,
};
