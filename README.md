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
4. `npm run dev`, then open http://localhost:3000/admin.

## Moving the photos to S3

`npm run photos:move` copies everything in `public/products`, `public/gallery` and `public/video` to the bucket, checks each copy, then points the shop at them. It is safe to run again. `npm run photos:move -- --undo` goes back to the files in `public/`, so keep them.

Without `MONGODB_URI` the shop still runs, using the files in `data/`, and orders go by email or Instagram.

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
