# Kilnhouse

**English** | [Русский](README.ru.md)

A landing page for a fictional pottery studio in Poltava. Visitors shape clay on a spinning wheel, glaze it, fire it in a kiln and book a class.

**[Open the site](https://daniilmedvin.github.io/kilnhouse/)**

![First screen: a clay mug on a potter's wheel in a sunlit workshop](docs/images/hero.webp)

- Pull the clay with the cursor or the keyboard: sideways to widen the wall, up to raise it. The volume stays the same, finger marks stay too, and a rushed hand makes the piece crooked.
- Choose one of five glazes. They look like chalk until the piece is fired.
- The kiln heats up to 1220 °C, and the clay goes from dull red to orange. The real glaze colour shows when it cools.
- The site names what you made, such as a bowl or a bottle, and attaches it to the booking form.
- Phones get pictures instead of 3D, so three.js is not downloaded.

| Firing | Booking |
|---|---|
| ![A vase glowing in a brick kiln](docs/images/kiln.webp) | ![Booking form with the visitor's own vase attached](docs/images/booking.webp) |

<img src="docs/images/mobile.webp" alt="First screen on a phone" width="260">

The clay is a live three.js mesh. The room and the kiln are Blender frames blended by temperature, with flames and sparks drawn on top: `tools/room.py` renders them, `tools/pots.py` renders the other pottery.

This is a demo: the studio, prices and schedule are made up, the photos are from Unsplash, and the form sends nothing. The site is in Russian.
