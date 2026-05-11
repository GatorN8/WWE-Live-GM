# WWE Fantasy Risk Roster Update

Root-ready update.

## Added
- Inactive, alumni, producer, rumor, and placeholder roster support
- Risk status fields on talent
- Risk level fields
- Appearance bonus field
- Commissioner notes
- Roster Manager can add/edit risk picks
- Draft cost discounts for risk picks
- Expected weekly show picks can earn large appearance bonuses if risky talent actually appears

## Risk categories
- Active
- Inactive
- Alumni
- Producer
- Rumor
- Placeholder

## Gameplay idea
Risk picks are cheaper to draft, but they may produce little or nothing unless they appear. If they do appear, they can earn a major bonus.

Examples:
- Mystery Opponent
- Surprise Return
- Alumni legend appearance
- Producer appears in an authority segment
- Inactive star returns

## Supabase
Run the updated schema.sql because this adds new talent columns.

Then run seed.sql to add the starter risk picks.

1. supabase/schema.sql
2. supabase/seed.sql

## Build fix
This version fixes the API route title-parser regex issue that caused Vercel build errors.


## SQL seed fix
This version removes duplicate talent IDs inside the same bulk insert so Supabase no longer throws:
ON CONFLICT DO UPDATE command cannot affect row a second time.

## Build fix
This version removes fragile RSS regex literals from the news and cards API routes.

## Live news + weekly preview update
- Adds a scrollable Live News panel.
- Adds a Weekly Preview tab.
- Weekly Preview highlights Raw/SmackDown within the 3-hour pre-show window.
- Preview/card headlines link to source articles.

## Main game + weekly draft window update
- Main fantasy game and GM Booker side game are separated on the league dashboard.
- Opening draft can be closed/locked by the commissioner.
- After the opening draft is locked, new roster adds are only allowed Wednesdays from 12 PM to 4 PM Eastern Time.
- Starting bank is now $125M for stronger opening rosters.

## Optional Supabase SQL for existing leagues
If you already created leagues and want to raise current player cash for testing, run:

update league_members
set cash = greatest(cash, 125000000);

update leagues
set starting_bank = 125000000;

## Build fix
This version fixes the duplicate draft page import for canDraftNow and weeklyDraftWindow.

## Prediction betting + contract rebalance update
- Adds Live Prediction Bets using fantasy TKO shares only.
- Players can bet on match result, match length, title changes, returns, segments, and custom props.
- Adds prediction_bets table.
- Rebalances fantasy contract values so featured stars are more affordable and top legends are chase picks.
- Starting bank is now 1,000,000 fantasy cash.
- Undertaker and top legends are expensive rare chase picks.

## Supabase
Run schema.sql because this adds prediction_bets.

## Mythic legends update
- Adds more mythic chase legends, not just Undertaker.
- The Rock, Stone Cold, John Cena, Undertaker, Hulk Hogan, Shawn Michaels, Triple H, Batista, Brock Lesnar, Ric Flair, Andre, and similar names can now price as Mythic/Legendary picks.
- Mythic legends are expensive and high-risk/high-upside.
- Their rare appearances can generate huge fantasy bonuses.

## Living legends cleanup
- Removes deceased/in-memoriam legends from the playable draft pool.
- Keeps the chase legend idea focused on living alumni, special attractions, rumors, and mystery placeholders.
- The seed file now deletes removed deceased legend IDs from Supabase if they already exist.

## Layout polish update
- Adds a sportsbook/fantasy-style shell with desktop side navigation and mobile dropdown navigation.
- Adds stronger dashboard stat tiles.
- Refines the league lobby, league dashboard, home page, and prediction betting page.
- Improves live news visibility and quick actions without changing the database.

## Menu + Cageside update
- Menu is now always reachable.
- Adds a sticky top menu and floating quick menu.
- Adds Cageside Seats to news/source resources.
- No new Supabase table is required.
- Optional: run seed.sql if you want Cageside saved into the result_sources table.

## Solo betting update
- Betting now works in one-player mode.
- Adds generated Raw, SmackDown, and PLE prediction markets from preview/news headlines.
- Users can wager fantasy cash or TKO stock.
- Solo mode bets are against the house.
- Multiplayer still supports player-vs-player custom markets.
- Adds /api/generated-markets route.
- Adds new prediction_bets fields for cash wagers and market type.

## Supabase
Run schema.sql because this adds optional betting columns:
- stake_cash
- stake_type
- payout_multiplier
- market_source
- market_kind

## Betting lock update
- Generated Raw and SmackDown betting markets now lock 1 hour before showtime.
- Lock status appears on the Betting page.
- Locked markets disable Cash and TKO wager buttons.
- PLE markets show a commissioner-review note because PLE start times vary.

## WCW Nitro-inspired theme update
- Updates the UI color system to a late-90s Nitro-inspired look.
- Uses dark arena tones, electric blue highlights, hot red accents, chrome-like neutrals, and TV-broadcast style glow/scanline touches.
- No logos were added; this is a theme inspiration update only.

## Show cards update
- Adds /api/show-cards to build upcoming Raw, SmackDown, NXT, and PLE card boards from live preview/card headlines.
- Adds Upcoming Show Card panels to Weekly Preview, Cards, and Betting.
- Betting page can now create wagers directly from show-card items.
- Each card item includes source link, show, card type, confidence, and suggested bet types.

## Clean card prediction update
- Betting and upcoming card pages now hide source links from the main user view.
- Upcoming cards focus on matches, segments, prediction confidence, and prediction options.
- Prediction options include winners, match length, segment length, finish type, title result, and surprise return/debut.
- Source URLs may still be used behind the scenes to generate card data, but they are no longer shown on the betting/card panels.

## Better match card cleanup
- Filters out generic preview/how-to-watch/start-time/ticket headlines.
- Upcoming card and betting pages now show only bettable match or segment-style items.
- Card labels are cleaner and shorter.
- Prediction options focus on winner, match length, finish type, segment outcome, and segment length.

## Manual card builder update
- Adds manual_card_items table.
- Adds a league Card Builder page.
- Commissioners can manually add matches, title matches, promos, segments, returns, and surprises.
- Manual card items appear on the Betting page and Upcoming Show Card board.
- Manual items can be hidden or deleted.
- Manual items generate prediction options for winners, length, finish type, segment outcome, and surprise results.

## Supabase
Run schema.sql because this adds manual_card_items.