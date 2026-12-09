# Skincare Cabinet

**English** | [简体中文](README.zh-CN.md)

A local skincare shelf for full-size products and samples. Keep product details, quantities, purchase costs, photos, and expiry dates together in your browser.

Built with vanilla JavaScript, CSS, and Python's standard library. No build step, cloud database, API key, or AI model download is required. The app interface currently uses Simplified Chinese.

## Preview

Previews use **real Chinese product names and product images**, with permission. **All prices, quantities, acquisition sources, dates, usage statuses, and statistics are fictional demo values**, not personal records. Only static screenshots are included; the app still starts with an empty collection.

### Your shelf at a glance

An overview of products in use, unopened stock, upcoming expiry dates, and quick access to the import prompt.

![Dashboard with real products and fictional demo values](docs/previews/overview.png)

### Browse your products

Switch between compact vertical cards and horizontal cards. Search, filter, sort, and apply changes to multiple records.

![Product library with real product images and fictional demo values](docs/previews/product-library.png)

### Add and customize

Upload a product image or provide an image URL, paste structured product information, and choose a cartoon illustration and color.

![Product editor populated with fictional demo values](docs/previews/product-editor.png)

## Quick start

Install Python 3, clone this repository, then run:

```sh
git clone https://github.com/Stress-Puppy/skincare-cabinet.git
cd skincare-cabinet
python3 serve.py --no-browser
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173) in your browser. The server binds only to the local loopback address. Keep using the same address and browser to access your saved collection.

On macOS, the included `.command` launcher provides the same startup command. It does not automatically open a browser.

## Features

- Separate shelves for full-size products and samples.
- Product photos from uploaded files or image URLs, available offline after saving.
- Single and batch entry from GPT-prepared text or JSON, with review before saving.
- Quantities, unit costs in AUD or CNY, and gift-source icons.
- Package expiry and period-after-opening tracking, including month-only dates.
- Chinese product-card names with full bilingual names in product details.
- Batch categorization, sample marking, and gift-source updates.
- Duplicate detection with an explicit choice to add stock or keep the existing quantity.
- Brand pages, selectable cartoon illustrations, color options, and layout choices.
- JSON backup export and import.

## Data and privacy

This repository contains application code, interface illustrations, synthetic tests, and selected product-preview screenshots. The screenshots combine authorized Chinese product names and product images with fictional prices, quantities, acquisition sources, dates, usage statuses, and statistics. Real personal values are not used. No product-record files, purchase histories, receipts, personal snapshots, backups, or user-specific correction scripts are included.

Products and uploaded images are stored in the current browser's IndexedDB database, `skincare-cabinet`. Product records are not sent to GitHub. When importing an image URL, the local Python server requests that image from its source.

Brand logos are optional. `dist/brand-logos.json` starts empty; brands without a logo use a text link. To add your own mapping:

```json
{
  "Example Brand": {
    "src": "brand-logos/example.svg",
    "alt": "Example Brand"
  }
}
```

The local photo and prepared-batch folders are ignored by Git. The prepared-batch loader retains only an `example` placeholder key, with no bundled product records.

## Checks

Node.js is needed only to run the frontend logic tests:

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -p 'test_*.py'
```

## Project structure

| Path | Purpose |
| --- | --- |
| `dist/` | Frontend pages, styles, and modules |
| `serve.py` | Local HTTP server |
| `remote_images.py` | Remote-image fetching and validation |
| `tests/` | Frontend logic and image-service tests |
| `docs/previews/` | Real product images with fictional demo values |

The project runs locally by default. No hosted deployment is configured.
