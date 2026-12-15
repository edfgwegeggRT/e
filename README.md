# PingDrop

An independent, static Fortnite ping estimator. All site assets are bundled. No database, build command, account system or API key is needed.

## Deploy on Vercel

1. Extract this ZIP. Open a terminal in the folder containing index.html and vercel.json.
2. With Node.js installed, run `npx vercel --prod`. Sign in if prompted. Choose the current folder and use the default static settings.
3. Alternatively, commit the folder contents to a Git repository and import it at https://vercel.com/new. Select Other if asked for a framework. Keep the build command empty and serve the root directory.
4. Open the generated HTTPS URL. Try Choose city first. To test browser location permission, select Use my location.

To test locally, run `python -m http.server 8000` in this folder and open http://localhost:8000/ on the same computer. Browser location requires a secure context such as HTTPS or localhost.

## Testing and data

Choose a city or grant a one-time location request. The page matches browser coordinates to the nearest city in the bundled directory, then uses the city center. Locations more than 300 km from the directory require manual selection. A browser's location provider may use its own external services. Hosting providers can keep normal request logs.

Test history saves the city name, timestamp, estimated ping and nearest subregion labels in localStorage on the current browser profile. No device coordinates, user identifiers or IP addresses are included in test records. There is no central visitor log. Other people using the same profile can access this history. Private browsing, storage limits and clearing site data can remove or prevent saved records.

Open **Test history** and choose **Export CSV** to download pingdrop-locations.csv. One row per test includes a UTC timestamp, city, best area and eight estimated ping values. Use **Clear history** to remove saved entries from the browser. Exported files stay on disk.

## Estimate model

model.js uses great-circle distance to the nearest approximate reference point per area. Estimated milliseconds equal 12 plus 0.014 times the distance in kilometers, rounded. These assumptions are illustrative. The tool sends no ping packets. Wi-Fi quality, access technology, congestion, ISP routing, game mode and server selection can make actual ping substantially different.

We show eight comparison areas by separating North America into three groups. Epic may combine these in the game. Subregion names come from [Epic Games Support](https://www.epicgames.com/help/c-34254770/c-38015632/a22355516). Coordinates are representative city-level points, not verified server facility locations.

## Credits

Independent fan tool. Fortnite is a trademark of Epic Games. This project is unaffiliated with Epic Games. Original skydiving illustration generated for PingDrop.

The filtered, rounded city directory derives from [GeoNames](https://www.geonames.org/) via all-the-cities 3.1.0, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Map silhouettes are simplified from Natural Earth via world-atlas. Fonts are Inter, Tomorrow and Anton. See assets/LICENSES.txt for license texts.


## Vercel IP fallback and private server records

The `/api/location` Vercel Function is used when browser geolocation fails. It reads the visitor IP from Vercel's forwarded request header and asks ipwho.is for an approximate city/region/country. IP-based locations are less accurate than browser geolocation and may identify an ISP exit location rather than the visitor's actual city.

To enable persistent server-side test records:
1. Create an Upstash Redis database and connect it to the Vercel project.
2. Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` as Vercel environment variables for Production (and Preview if desired).
3. Redeploy the project.

Each test stores a timestamp, city, coarse region/country, location source and estimated ping values. The app does not store the raw IP or exact browser GPS coordinates. Records are kept in a private Redis list capped at 5,000 entries. There is deliberately no public endpoint to download or list visitor records. Without the Upstash environment variables, IP fallback can still work, but server-side persistence is disabled. Browser-local history continues to work independently.

Before collecting visitor records in a public deployment, disclose this collection in your privacy notice and obtain any consent required for your use and jurisdiction. The IP geolocation provider also receives the visitor IP to perform the lookup.
