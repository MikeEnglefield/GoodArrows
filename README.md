<img src="icons/icon.svg" width="96" alt="Good Arrows icon: a dart in the bull of a dartboard">

# Good Arrows

Darts practice games for your phone, tablet or computer. Pick a game, tap in your darts, and try to beat your best.

**Play it: https://mikeenglefield.github.io/GoodArrows/**

![The home screen, Lock On, Checkout and Barney on a phone](docs/screens.png)

## The games

**Lock On.** Pick a number and hit it as many times in a row as you can. Doubles and trebles count the same as singles. Tap +1 for each hit, or +3 when all three darts land. One miss and you're back to 0. The board shows your best run on every number.

**Checkout.** You get a random score of 170 or less and count how many darts it takes to finish on a double or the bull. The next dart to aim for lights up on the board, starting at T20, T20, Bull for 170, and changes with whatever you hit. One, two and three-dart finishes each keep their own best.

**Barney.** Inspired by Raymond van Barneveld's practice game. Go from 1 to 20 with three darts at each number. A single is 1 point, a double 2 and a treble 3, so a perfect round is 180. As you play, it shows whether you're ahead of your best round.

## Put it on your home screen

Open the link above on your phone, then:

- **iPhone or iPad:** in Safari, tap Share, then Add to Home Screen.
- **Android:** in Chrome, open the menu, then Add to Home screen or Install app.

It opens full screen with its own icon, and works without a connection after the first visit.

## Your scores

Scores are saved in your browser, on your device. There's no account and nothing is sent anywhere. That also means:

- Clearing your browser data deletes your scores.
- Each device, and sometimes each browser or home screen app, keeps its own scores.
- Safari can clear a website's data if you don't visit for a while. Adding the app to your home screen helps avoid that.

To move scores or keep them safe, open the menu on the home screen and use **Copy backup** and **Restore**.

## Keyboard shortcuts

| Key | Lock On | Checkout | Barney |
| --- | --- | --- | --- |
| `0` | Missed | Miss | Miss |
| `1` | One dart hit | Hit the suggested dart | Single |
| `2` | | | Double |
| `3` | All three hit | | Treble |
| `U` or `Backspace` | Undo | Undo | Undo |

## Hosting

It's a static site with no build step, served by GitHub Pages from the `main` branch. Push a change and the site updates itself. To host your own copy:

1. In this repository, go to **Settings**, then **Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Pick **main** and **/ (root)**, then **Save**.

The site appears at the link above after a minute or two. To run it locally, open `index.html` in a browser.

## Adding a game

Every game is one object in the `MODES` list in `index.html`. Add another and the home screen, saving, undo and menu pick it up.

| Part | What it does |
| --- | --- |
| `id`, `name`, `blurb`, `how`, `colour`, `on` | Name, wording, background and text colours |
| `rec()` | Blank saved records |
| `start(rec, previous)` | State for a new game |
| `act(game, rec, action, ...args)` | Handles a tap and updates the game and records |
| `view(game, rec)` | Returns the `score`, `board` and `ctl` (buttons) HTML |
| `best(rec)` | The best score line on the home screen |
| `recent(rec)` | Values for the recent results chart |
| `result(game)`, `options(game)` | Optional: end of game panel, extra menu choices |

A button with `data-act="name:value"` calls `act` with that name and value. `board()` draws the dartboard and can light up, dim, label or make tappable any segment.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The whole app |
| `manifest.webmanifest`, `icons/` | Name and icons for the home screen |
| `sw.js` | Lets the app open offline |

## Credits

Lettering is [Sofia Sans](https://github.com/lettersoup/Sofia-Sans), used under the SIL Open Font License. This is a personal project and isn't connected to or endorsed by Raymond van Barneveld.
