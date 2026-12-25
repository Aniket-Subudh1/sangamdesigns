# Sangam Designs

The shop and its admin panel (`/admin`), on Next.js and MongoDB.

## Setup

1. Put these in `.env.local` (never commit it), and in the hosting settings for the live site:

   | Name | What it is |
   | --- | --- |
   | `MONGODB_URI` | Database address. Use a login limited to the `sangamdesigns` database |
   | `MONGODB_DB` | `sangamdesigns` |
   | `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | Optional. Stores photos in this S3 bucket, under `sangamdesigns/media/`. Use a key limited to that folder. Without them, uploads go in the database |
   | `S3_ENDPOINT` | Optional. Only for S3-compatible stores such as Cloudflare R2 |
   | `SITE_URL` | Optional. The shop's address, such as `https://example.com`, for the sitemap and shared links. On Vercel it follows the live domain |

2. `npm run db:import` copies the products, categories and gallery in `data/` into an empty database. It never overwrites anything.
3. `npm run admin:create` makes the owner login.
4. `npm run shop`, then open http://localhost:3000/admin.

## Running it

- `npm run shop` is for everyday use. It builds the finished version, which takes a few seconds, then runs it. Pages open much faster than with `npm run dev`.
- `npm run dev` is for changing the code. Changes show at once, but the first visit to each page is slow.

`vercel.json` runs the live site in Mumbai (`bom1`). Keep it in the same region as the database and the bucket: every page asks the database something, so distance slows down everything.

## Moving the photos to S3

`npm run photos:move` copies everything in `public/products`, `public/gallery` and `public/video` to the bucket, checks each copy, then points the shop at them. It is safe to run again. `npm run photos:move -- --undo` goes back to the files in `public/`, so keep them.

Then run `npm run photos:sizes`. It stores each photo in the smaller sizes the pages use (listed in `lib/photo-sizes.ts`), so the server doesn't have to shrink them for every visitor. New uploads get their sizes by themselves, and a missing size is made the first time someone needs it. It is safe to run again; run it after changing the list of sizes.

Without `MONGODB_URI` the shop still runs, using the files in `data/`, and orders go by email or Instagram.

## Cancellations, returns and store credit

After updating a shop that already has a database, run `npm run db:indexes` once. It adds the indexes these need, changes no records, and is safe to run again. The new indexes also allow only one open request per order, and delete photos a customer added but never sent.

- Customers cancel an order themselves until it's packed. After that, or for a made-to-order piece, it's a request the team answers.
- Customers can return damaged, faulty or wrong pieces for the number of days in Website → Contact and payment (0 turns returns off). The team can take back anything, at any time.
- Requests are in Orders → Cancellations and returns, and on the order itself. Money is always sent by hand; the panel only records it.
- Customers' photos stay in the database (`requestPhotos`), not the bucket, and open only from that customer's order page or for a signed-in team member who can see orders.
- Bank and UPI details are deleted as soon as a request is closed.
- Store credit isn't money, so reports leave it out of money received and refunded.

The rules are in `lib/server/requests.ts` and `lib/server/credits.ts`.

## Tests

`npm test` needs a local MongoDB running as a replica set on port 27117 (or set `TEST_MONGODB_URI`). It never uses the live database.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
# sangamdesigns
