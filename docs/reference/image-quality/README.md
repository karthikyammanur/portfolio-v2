# Image quality comparison

Each PNG puts the earlier version on the left and the revised version on the right. The page crops come from Chromium screenshots. The archive crops show matching regions at the same displayed pixel scale.

## Opening photos

The desktop viewport was 1440 x 900 at DPR 1. The phone viewport was 375 x 812 at DPR 3. Sizes in the table are decoded image pixels.

| Page | Desktop delivery | Phone delivery |
| --- | --- | --- |
| Work | 1200 x 320 to 1600 x 900 | 1200 x 320 to 1280 x 2560 |
| Experience | 800 x 320 to 1024 x 576 | 800 x 320 to 384 x 768 |
| Hackathons | 1200 x 320 to 1600 x 900 | 1200 x 320 to 1280 x 2560 |
| Beyond | 1200 x 320 to 1600 x 900 | 1200 x 320 to 1280 x 2560 |
| Contact | 1200 x 320 to 1600 x 900 | 1200 x 320 to 1280 x 2560 |
| Archive | 1200 x 320 to 1600 x 900 | 1200 x 320 to 1280 x 2560 |

The Experience original is 1024 x 768. The viewport crop uses all available pixels for its aspect ratio and still grows in the browser. Galveston dusk (IMG_0427, 4032 x 3024) is a higher-resolution coastal alternative.

## Archive samples

At 1440 px viewport width, Dallas's first two landscape tiles each paint 935 CSS pixels wide. At DPR 1.25 their 800 px downloads rise to 1,143 and 1,000 px respectively. The next tile already served 1,200 px at DPR 1.25 and 1,600 px at DPR 1.5. The first Dallas lightbox paints 1,264 x 708 CSS pixels on desktop and uses the largest 1,143 x 640 source candidate after the fix. Cozumel's first 768 px-wide portrait can now use those 768 px in place of its old 400 px candidate.

At a fixed 800 px, the explicit Cloudinary good-quality setting added 91, 51, 408 and 188 bytes on IMG_0998, IMG_0406, IMG_0003 and IMG_20230518_105010 respectively. The comparison showed no clear improvement, so the site keeps its existing automatic quality rule.

### Archive originals at or below 1024 px wide

- WhatsApp_Image_2026-09-16_at_5.15.52_PM (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.52_PM_1 (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.52_PM_2 (1024 x 768)
- WhatsApp_Image_2026-09-16_at_5.15.52_PM_3 (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.52_PM_4 (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.52_PM_5 (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.53_PM (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.53_PM_1 (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.53_PM_2 (1024 x 768)
- WhatsApp_Image_2026-09-16_at_5.15.53_PM_3 (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.53_PM_4 (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.53_PM_5 (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.53_PM_6 (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.53_PM_7 (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.53_PM_8 (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.53_PM_9 (768 x 1024)
- WhatsApp_Image_2026-09-16_at_5.15.54_PM (1024 x 768)
- D8237A4B-40B8-40F0-B5D4-831E452AAA6E (1000 x 750)
- IMG_20220701_152435 (711 x 947)
- IMG_20220701_152635 (711 x 947)
- IMG_20220702_175449 (711 x 947)

## Local Lighthouse results

The table shows the worst LCP and blocking time across three runs per route. All runs had accessibility and performance scores of 100, zero CLS, and no failed image requests. The photo uses the browser's native lazy loading and low fetch priority so the masthead text can paint before the backdrop is decoded.

| Route | LCP (ms) | TBT (ms) |
| --- | ---: | ---: |
| / | 1593 | 0 |
| /projects/ | 1204 | 0 |
| /projects/icd-10-coding-assistant/ | 1203 | 38 |
| /projects/matcha/ | 1203 | 0 |
| /experience/ | 1206 | 0 |
| /hackathons/ | 1204 | 0 |
| /beyond/ | 1357 | 38 |
| /archive/ | 1151 | 0 |
| /archive/dallas/ | 1238 | 0 |
| /contact/ | 1206 | 0 |
