# File storage and uploads

`inspectUpload` in `lib/marketplace/uploads.ts` checks bytes, not the filename.

| Kind | Max size | Accepted |
| --- | --- | --- |
| Photo | 2_000_000 bytes | JPEG (`FF D8`), PNG (`89504e47`), WebP (`RIFF`....`WEBP`) |
| Resume | 5_000_000 bytes | MIME `application/pdf` and a body starting with `%PDF` |

SVG and a text file renamed to `.pdf` fail. Tests cover both.

Files are written under `apps/web/data/uploads` using the profile id as the basename. The profile row stores `photoFile`, `resumeFile`, and `resumeName`. The photo route serves the bytes with no auth. The resume route requires `canRevealPrivate`.

`store.json` is written by `persist`: write `store.json.tmp`, delete `store.json`, rename the temp file. Windows cannot rename over an existing file, which is why the delete is there. A crash between delete and rename loses the file until the next seed. Copy the file before experimenting.

The seed writes sample PDFs with `resumePdf` so resume tests have a real header. Those PDFs are placeholders, not parsed CVs.

Neither store nor uploads are in Git. Production needs a disk that survives deploys, or a later move to object storage. The resume authorization check must stay in the request path if the files move.
