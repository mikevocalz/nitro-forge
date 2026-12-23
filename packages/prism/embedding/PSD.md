# Prism web image layers

Prism opens PNG, JPEG and WebP images supported by the browser. Commit paint,
eraser, clone and fill changes to the source pixel layer. A selection limits
the affected region. Keep a Prism project for editable text, vector nodes,
linked frames, masters, page order and layer adjustments.

## Photoshop interchange

A PSD export contains the active page at its pixel size, a merged preview,
and separate raster layers for the background, assigned master and page
content. Each layer keeps its name, visibility, opacity, lock and supported
blend mode. Layer pixels are clipped to the page. Type, paths and adjustments
are rendered into those pixels. A fully transparent layer keeps a transparent
placeholder. The browser limits the total decoded PSD image budget to 256 MiB.

The importer uses the same layer order and reads ordinary pixel layers
including their offsets. A file with groups, live masks, clipping, unsupported
blending, effects or adjustments opens as one layer named **PSD composite**,
using the merged image stored by the originating editor. Reopen the original
in its own editor for access to those features.

## Browser verification

The browser fixture in `pixel.test.web.ts` exposes `verifyPixel()`. Bundle it
for the browser and call it from a page on localhost. The checks cover
pen pressure, stroke opacity, clone alpha, selection clipping, fill boundaries,
color adjustments, PNG import, cropping, layered PSD round trips and the
merged-image fallback for groups.

## Third-party notices

The PSD reader and writer are loaded on demand. No third-party image or
brush assets are used.

### ag-psd

The MIT License (MIT)

Copyright (c) 2016 Agamnentzar

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.



Any image or brush files included in this repository are not covered by this
license and belong to their copyright holders.

CMYK to RGB conversion coefficients in src/psdReader.ts are taken from pdf.js
(https://github.com/mozilla/pdf.js), Copyright 2012 Mozilla Foundation,
licensed under the Apache License, Version 2.0
(http://www.apache.org/licenses/LICENSE-2.0).

### pako

(The MIT License)

Copyright (C) 2014-2017 by Vitaly Puzrin and Andrei Tuputcyn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

### base64-js

The MIT License (MIT)

Copyright (c) 2014 Jameson Little

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
