# Tanchjim HID

[![jsDelivr](https://data.jsdelivr.com/v1/package/gh/shio265/TanchjimHID/badge)](https://www.jsdelivr.com/package/gh/shio265/TanchjimHID)

A JavaScript/TypeScript library for connecting to, reading, and writing PEQ
settings on supported Tanchjim DSP devices via WebHID. Runs in browsers that
support WebHID.

## Supported devices

| Name | Protocol | Status |
| --- | --- | --- |
| SPACE PRO | WalkPlay | Supported |
| OLA II DSP | WalkPlay | Supported |
| STARGATE II | WalkPlay | Supported |
| ONE DSP | KTMicro | Supported |
| BUNNY DSP | KTMicro | Supported |
| FISSION | KTMicro | Supported |

## Setup

### GitHub Packages

Add the following to your application's `.npmrc`:

```ini
@shio265:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_PACKAGES_TOKEN}
```

Set a GitHub **classic** PAT with the `read:packages` permission in the
`GITHUB_PACKAGES_TOKEN` environment variable, then install the package:

```sh
bun add @shio265/tanchjim-hid
```

Import it in your application:

```js
import { createClient } from '@shio265/tanchjim-hid';
```

### jsDelivr

```js
import { createClient } from 'https://cdn.jsdelivr.net/gh/shio265/TanchjimHID@0.1.0/src/index.js';
```

Replace it with another release version if needed.
[Browse the CDN files](https://www.jsdelivr.com/package/gh/shio265/TanchjimHID).

## Usage

Both methods use the same client API. Add these buttons to your page:

```html
<button id="connect">Connect and read configuration</button>
<button id="save">Write EQ</button>
<button id="disconnect">Disconnect</button>
```

Add the following JavaScript after your chosen import. For jsDelivr, put the
import and this code in a `<script type="module">` after the buttons.

```js
const tanchjim = createClient();

document.querySelector('#connect').onclick = async () => {
  try {
    const device = await tanchjim.connect();
    if (!device) return; // The user cancelled device selection.

    console.log('Device:', device.model);
    console.log(await tanchjim.readConfig());
  } catch (error) {
    console.error(error);
  }
};

document.querySelector('#save').onclick = async () => {
  try {
    const result = await tanchjim.writeConfig({
      filters: [{ type: 'PK', freq: 1000, gain: -3, q: 1 }],
      globalGain: 0
    });
    console.log(result);
  } catch (error) {
    console.error(error);
  }
};

document.querySelector('#disconnect').onclick = () =>
  tanchjim.disconnect().catch(console.error);
```

## Development and release

Bun 1.4.3 or later is required:

```sh
bun install --frozen-lockfile
bun run check
bun pm pack
```
