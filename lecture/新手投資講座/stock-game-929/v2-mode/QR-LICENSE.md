# QR encoder source and license

`qr-encode.cjs` was copied without functional changes from `pdfmake` 0.3.7, `js/qrEnc.js` (installed in this workspace as `node_modules/pdfmake/js/qrEnc.js`). Its embedded source notice reads:

> qr.js -- QR code generator in Javascript (revision 2011-01-19)
> Written by Kang Seonghoon <public+qrjs@mearie.org>.
>
> This source code is in the public domain; if your jurisdiction does not
> recognize the public domain the terms of the Creative Commons CC0 license
> apply. In the other words, you can always do what you want.

Only this public-domain QR encoder is vendored; `server.mjs` creates the SVG for the current request host and V2 player path. The QR contains no player or host token.
