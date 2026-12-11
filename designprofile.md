# SpaceCadet — Design Profile

> **SUPERSESSION NOTE (Render-inspired visual reengineering, current).**
> The visual direction in this document's body — warm orange-to-red
> palette, pill geometry, Airbnb-referenced light marketplace — is
> **superseded** by the Render-inspired reengineering directive:
> electric lime (#C5F36B) → bright green (#77CF5B) → emerald (#159B63) →
> deep forest (#075C3B) on white / near-black (#080D0A), sharp 1px
> architectural borders, minimal radius, oversized typography,
> dimensional hero geometry, cursor-reactive dark footer, focused auth
> layout without market chrome, and authenticated-only mobile bottom
> navigation. The live token source of truth is
> `apps/web/app/globals.css` (`@theme` + `--sc-*`) mirrored in
> `apps/mobile/lib/theme.ts`. Everything below this note is retained as
> historical guidance for product principles (trust honesty, price-unit
> clarity, accessibility, functional parity) that still apply; where the
> body conflicts with the new tokens/geometry, the new tokens win.
> No orange, red, purple, or pink brand accents remain.

**Document:** `designprofile.md`  
**Product:** SpaceCadet  
**Version:** 1.0 (superseded visually — see note above)  
**Status:** Design direction and implementation standard  
**Applies to:** Public website, customer and seller dashboards, admin interface, PWA, Android application (APK/AAB)  
**Brand direction:** Premium, light, welcoming, modern marketplace; warm orange-to-creative-red identity  

> **Purpose.** This document defines the visual language, interaction patterns, responsive behaviour and cross-platform design standards for SpaceCadet. It should be used alongside `SPEC.md`. `SPEC.md` defines what the product does and how the system is structured; this document defines how the product should look, feel and behave.

---

## 1. Design vision

SpaceCadet should feel like a premium, thoughtfully curated marketplace: calm, spacious, confident, warm and easy to use. The reference is the quality of experience associated with leading hospitality and consumer marketplaces: generous whitespace, excellent photography, restrained typography, clear search, rounded surfaces, simple navigation and frictionless discovery.

The design should take inspiration from the **premium, light and approachable marketplace aesthetic** the team admires in Airbnb's website, without copying Airbnb's logo, wordmark, exact layout, iconography, proprietary components, illustrations or distinctive brand assets. SpaceCadet must have its own recognisable identity.

### 1.1 Brand personality

SpaceCadet is:

- **Welcoming:** understandable to first-time users and non-technical customers.
- **Confident:** professional enough for high-value property, land and vehicle transactions.
- **Curious:** encourages discovery and exploration.
- **Modern:** feels like a well-funded, current digital marketplace.
- **Trustworthy:** makes pricing, seller identity, verification and transaction status clear.
- **Regional, not provincial:** designed for East Africa, without relying on clichés or stereotypical visual treatments.

SpaceCadet is not:

- A generic classifieds template.
- A dark, terminal-like technology product.
- A loud discount-shopping website.
- A property agency brochure.
- A copy of Airbnb or any other marketplace.
- An interface filled with gradients, glass effects, heavy shadows or decorative animations.

### 1.2 Core product promise

**Find it. Rent it. Buy it. Sell it.**

The interface must make these actions easy to understand. The design must work across accommodation, homes, land, vehicles, equipment and future asset types without making the experience feel cluttered or inconsistent.

---

## 2. Non-negotiable design principles

1. **Light by default.** Use white and warm off-white surfaces, dark readable text and subtle neutral borders. Dark themes are not part of the initial product direction unless introduced as a separately researched feature later.
2. **Content first.** Listings, photos, prices, locations and useful details take priority over decoration.
3. **Whitespace is functional.** Use generous spacing to establish hierarchy and reduce cognitive load.
4. **Pills with purpose.** Use pill shapes for navigation, search, filters, tabs and compact actions. Do not turn every card, panel, input and container into a pill.
5. **Soft geometry.** Cards and controls use rounded corners, but not excessive rounding that makes the interface look childish.
6. **One primary action per context.** Each screen or card should make its main next step obvious.
7. **Category-aware experiences.** Filters, forms, listing attributes and calls to action must adapt to the selected asset and transaction type.
8. **Trust is explicit.** Never imply that a seller, asset, title or document has been verified beyond the checks actually completed.
9. **Responsive, not merely shrunk.** Desktop, tablet and Android layouts must be intentionally composed for their form factors.
10. **Consistent across platforms.** Web and Android share brand tokens, component principles, terminology and interaction logic, while respecting native platform conventions.
11. **Accessible by design.** Contrast, keyboard interaction, screen-reader names, touch target size and reduced-motion preferences are requirements, not polish items.
12. **No fake affordances.** Buttons, icons, tabs and navigation items must perform the action their appearance promises.

---

## 3. Brand colour system

The SpaceCadet identity sits in a warm spectrum from energetic orange to expressive red. The palette should feel optimistic and distinctive while remaining sophisticated enough for high-value transactions.

Use orange as the energetic brand cue and red as the expressive accent. Use a deeper orange-red for important solid buttons so white button text remains readable.

### 3.1 Core brand palette

| Token | Hex | Intended use |
|---|---|---|
| `brand-orange-50` | `#FFF4EC` | Warm background tint, selected category surfaces |
| `brand-orange-100` | `#FFE5D3` | Soft highlights, subtle chips |
| `brand-orange-300` | `#FFAB72` | Illustrative accents, decorative highlights |
| `brand-orange-500` | `#F97316` | Brand orange, icons and accent details |
| `brand-orange-600` | `#E85D20` | Strong orange accent, hover on orange surfaces |
| `brand-red-50` | `#FFF0EF` | Soft red background tint |
| `brand-red-100` | `#FFDAD6` | Selected states and subtle red highlights |
| `brand-red-400` | `#F36B62` | Expressive red accent |
| `brand-red-500` | `#E44745` | Brand red, secondary accent |
| `brand-red-700` | `#B9362A` | Deep brand red for strong contrast contexts |
| `brand-primary` | `#C94326` | Primary solid CTA background with white text |
| `brand-primary-hover` | `#AD351F` | Primary CTA hover/pressed state |
| `brand-gradient` | `linear-gradient(110deg, #E85D20 0%, #E44745 100%)` | Restrained brand moments: hero detail, selected promotional artwork, occasional decorative accent |

**Usage rules:**

- Do not use the gradient as the background of every button, card, header or page.
- The default primary button is a solid `brand-primary` surface with white text.
- Orange and red are accents, not replacements for neutral page backgrounds.
- Use the gradient sparingly. It should create recognition, not visual noise.
- Do not use bright orange or red for long paragraphs or small text on white backgrounds.
- Do not communicate status through colour alone; always include a label or icon.
- Do not invent a status colour to make a listing appear more trustworthy.

### 3.2 Neutral palette

| Token | Hex | Intended use |
|---|---|---|
| `neutral-0` | `#FFFFFF` | Cards, sheets, nav surfaces, form surfaces |
| `neutral-25` | `#FCFBFA` | Main app background where a subtle warm cast is useful |
| `neutral-50` | `#F8F7F5` | Secondary page backgrounds and grouped sections |
| `neutral-100` | `#F1EFEC` | Hover surfaces, muted chips |
| `neutral-200` | `#E7E4E0` | Borders and dividers |
| `neutral-300` | `#D6D1CB` | Stronger borders and disabled outlines |
| `neutral-500` | `#827C76` | Secondary text and muted icons |
| `neutral-600` | `#68625D` | Supporting text |
| `neutral-700` | `#48433F` | Secondary headings |
| `neutral-800` | `#302C29` | Main text |
| `neutral-900` | `#211E1C` | High-emphasis headings and primary text |

Use `neutral-0` or `neutral-25` for most backgrounds. Avoid large blocks of pure grey. A very subtle warm neutral keeps the visual identity welcoming without making the interface beige.

### 3.3 Semantic colours

| Token | Hex | Meaning |
|---|---|---|
| `success` | `#16845B` | Confirmed success, completed steps |
| `success-soft` | `#EAF6F0` | Success backgrounds |
| `warning` | `#A96512` | Attention required, pending actions |
| `warning-soft` | `#FFF5E5` | Warning backgrounds |
| `danger` | `#C43D3D` | Errors, destructive actions, rejected states |
| `danger-soft` | `#FDEEEE` | Error backgrounds |
| `info` | `#356C9A` | Informational states |
| `info-soft` | `#EDF5FB` | Information backgrounds |

Semantic colours must be consistent across web, Android and admin. Brand red is not automatically the same as an error state; use semantic `danger` for errors.

### 3.4 Colour accessibility

- All normal text must meet WCAG 2.2 AA contrast requirements (at least 4.5:1 against its background).
- Large text must meet at least 3:1 contrast.
- Meaningful controls, boundaries and state indicators must have sufficient non-text contrast.
- Do not place small white text over `#F97316` or other light orange surfaces where contrast is insufficient.
- The `brand-primary` solid CTA is intended for white button text; verify contrast in implementation rather than relying only on this document.
- Test gradient text and overlays separately; do not assume the whole gradient has consistent contrast.

---

## 4. Typography

Typography should be contemporary, friendly and highly legible. It should make prices, locations, categories and actions easy to scan.

### 4.1 Recommended typefaces

- **Primary family:** `Inter` for interface text, forms, prices, navigation and body copy.
- **Optional display family:** `Plus Jakarta Sans` for major marketing headings only, if it is already practical to load and maintain. If it adds unnecessary complexity or performance cost, use Inter throughout.
- Use locally bundled or optimally served font files. Provide system fallbacks.

Suggested CSS stacks:

```css
--font-sans: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
--font-display: "Plus Jakarta Sans", "Inter", sans-serif;
```

Do not use multiple unrelated typefaces. Avoid overly condensed, decorative or futuristic fonts.

### 4.2 Type scale

| Role | Desktop size | Mobile size | Weight | Line height |
|---|---:|---:|---:|---:|
| Display / hero | 48–56 px | 34–40 px | 650–750 | 1.08–1.15 |
| Page title | 32–40 px | 28–32 px | 650–700 | 1.15–1.25 |
| Section title | 24–28 px | 21–24 px | 600–700 | 1.2–1.3 |
| Card title | 16–18 px | 16–17 px | 600 | 1.3 |
| Body large | 17–18 px | 16–17 px | 400–500 | 1.5 |
| Body | 14–16 px | 14–16 px | 400 | 1.5 |
| Label / metadata | 12–14 px | 12–13 px | 450–600 | 1.35 |
| Microcopy | 11–12 px | 11–12 px | 400–500 | 1.4 |

Use tabular numerals for prices, counts, dates and other values that users compare. Do not use microcopy for important terms, payment details or legal disclosures.

### 4.3 Typography rules

- Use sentence case for headings and buttons.
- Avoid unnecessary all-caps labels.
- Keep line lengths comfortable; long descriptive text should not span the full desktop viewport.
- Do not truncate prices, important listing attributes, verification explanations or transaction statuses.
- Allow listing titles to wrap naturally up to a reasonable number of lines.
- Use weight and spacing to create hierarchy before adding colour.

---

## 5. Layout, spacing and geometry

### 5.1 Page canvas

- Primary background: `neutral-0` or `neutral-25`.
- Main content max width: approximately `1440px` for marketplace browsing; use a narrower reading width for long-form content.
- Standard desktop side padding: `40–64px`, adjusted for viewport width.
- Tablet side padding: `24–32px`.
- Mobile side padding: `16–20px`.
- Keep consistent page gutters across headings, search, cards and footer content.

### 5.2 Spacing scale

Use a consistent 4px-based spacing scale:

`4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96px`.

Prefer spacing tokens over arbitrary one-off values. Dense admin tables may use tighter spacing than the public marketplace, but must still align with the same scale.

### 5.3 Corner radii

| Token | Value | Use |
|---|---:|---|
| `radius-xs` | 6 px | Small labels and compact controls |
| `radius-sm` | 10 px | Inputs and small buttons |
| `radius-md` | 14 px | Standard cards and menus |
| `radius-lg` | 18 px | Listing cards, larger surfaces |
| `radius-xl` | 24 px | Hero panels and feature surfaces |
| `radius-pill` | 999 px | Pills, chips, segmented controls and circular actions |

Use pill geometry for navigation, filters and search. Use 14–20px radii for most cards. Avoid rounding every section into a huge capsule.

### 5.4 Shadows and borders

The visual language is primarily defined by whitespace and subtle borders, not heavy elevation.

Suggested shadows:

```css
--shadow-xs: 0 1px 2px rgba(33, 30, 28, 0.05);
--shadow-sm: 0 3px 10px rgba(33, 30, 28, 0.06);
--shadow-md: 0 8px 24px rgba(33, 30, 28, 0.10);
--shadow-overlay: 0 16px 48px rgba(33, 30, 28, 0.16);
```

- Default cards should have no obvious shadow or only `shadow-xs`.
- Use `shadow-sm` for floating search panels, menus and sticky controls when needed.
- Use `shadow-md` or `shadow-overlay` sparingly for overlays and elevated popovers.
- Prefer `1px solid neutral-200` to a heavy shadow for card boundaries.
- Avoid glassmorphism, thick borders, neon glow and excessive blur.

---

## 6. Navigation system

Navigation is one of the defining parts of the SpaceCadet experience. It should feel light, clear and premium, with pill-shaped controls and no unnecessary visual weight.

### 6.1 Desktop top navigation

Use a clean top header on a white surface:

- **Left:** SpaceCadet wordmark/logo.
- **Middle:** category navigation in a compact pill or segmented-pill arrangement.
- **Right:** “List an asset” action, language/country control when relevant, and user/profile menu.

Suggested top-level categories:

- Explore
- Stays
- Homes
- Land
- Vehicles
- Equipment

The exact labels may be adapted to product taxonomy, but avoid putting too many categories in the primary nav. Additional asset types should be discoverable through Explore or a category menu.

The active category should use a clear but restrained active state. Avoid a large coloured rectangle around every tab. Use subtle neutral or pale brand surfaces and a strong text/icon cue.

### 6.2 Desktop pill search

The primary search experience should be a prominent horizontal capsule beneath or integrated with the header, depending on the existing page structure.

Recommended search segments:

1. **What:** asset category or intent.
2. **Where:** city, neighbourhood, area or map location.
3. **When:** date/duration for bookable assets, where relevant.
4. **Budget:** optional price range or a context-specific control.
5. **Search action:** a distinct circular or pill-shaped brand button with a search icon and accessible label.

Rules:

- The pill must not become so crowded that labels and values are unreadable.
- Show contextual segments only when appropriate. Dates are relevant to stays and timed rentals, not land purchases.
- On selection, open a clear popover or panel anchored to the relevant segment.
- Include keyboard support and visible focus states.
- Search must work with Enter and the visible action button.
- A collapsed mobile search control should retain the current query context where useful.

### 6.3 Sticky behaviour

- Desktop header may remain sticky while scrolling, but must not consume excessive vertical space.
- If the search bar collapses on scroll, keep the category/location context discoverable.
- Avoid multiple competing sticky bars.
- Listing details may use a sticky booking/enquiry panel on desktop.

### 6.4 Mobile navigation

Mobile should use a compact top app bar and a bottom navigation bar for primary destinations.

Suggested bottom destinations:

- Explore
- Saved
- Inbox
- Activity (bookings/offers, according to account context)
- Profile

A prominent “List” action can be placed in the profile/seller workspace or presented as a contextual floating action where it does not compete with navigation.

Rules:

- Respect Android system navigation and status bars.
- Keep bottom navigation clear of gesture-navigation insets.
- Use icons with short text labels; do not rely on icons alone.
- The active destination should be unmistakable.
- Avoid more than five primary bottom navigation items.
- Seller and admin tools should not overload the customer bottom navigation.

### 6.5 Navigation states

Define consistent states for default, active, hover, focused, pressed, disabled and loading. Do not use colour alone to communicate selection.

---

## 7. Search filters and chips

Pill-shaped filters are an important part of the visual language.

- Use outlined or softly filled pills.
- Use a small radius/height that allows labels to remain legible.
- Selected filters should use a pale brand tint, stronger border or checkmark.
- Active filters should be removable individually and through a clear “Clear all” action.
- Filter counts should be subtle.
- Do not use a different colour for every filter category.
- On mobile, present complex filters in a full-height or near-full-height bottom sheet with Apply and Clear actions.
- Preserve applied filters when users open a listing and return to search.
- Avoid horizontally overflowing filter rows without a discoverable scroll affordance.

Filter options must be category-aware. Never show irrelevant options merely to fill the filter panel.

---

## 8. Listing cards and marketplace grids

Listing cards are core product components. They should be image-led, consistent and easy to scan.

### 8.1 Card structure

1. Large listing image or image carousel.
2. Optional concise status label only when meaningful.
3. Favorite/save action in a circular white control.
4. Listing title.
5. Location or locality.
6. Relevant category attributes.
7. Price and pricing unit.
8. Optional rating/review information only when based on real eligible reviews.

### 8.2 Card image treatment

- Default image ratio: approximately `4:3` for broad assets; use category-specific aspect ratios when they improve comparison.
- Use `object-fit: cover` and a consistent crop strategy.
- Maintain a consistent card image height within each grid row.
- Use responsive image sizes and lazy loading below the fold.
- Provide a neutral skeleton or placeholder while loading.
- Provide a designed fallback when no image exists.
- Do not stretch, distort or over-compress images.
- Avoid adding decorative text over listing photography.

### 8.3 Card geometry

- Image corners: approximately 16–20px.
- Card body: no enclosing heavy border by default; let spacing separate cards.
- Favorite button: circular, white, subtle shadow/border, minimum accessible target size.
- Card click area must not make nested buttons ambiguous.
- Use clear hover/focus feedback on web.

### 8.4 Card price clarity

Always make the pricing unit explicit:

- `TZS 120,000 / night`
- `TZS 850,000 / month`
- `TZS 45,000,000`
- `KES 3,500 / day`

Do not show a bare price when the pricing basis is material. Do not convert currencies silently. If currency conversion is shown, identify it as indicative and display the original listing currency.

### 8.5 Grid behaviour

Suggested responsive columns:

| Viewport | Columns |
|---|---:|
| Wide desktop (≥ 1440px) | 4–5, subject to card width |
| Desktop (1200–1439px) | 4 |
| Small desktop / tablet landscape (900–1199px) | 3 |
| Tablet portrait (600–899px) | 2–3 |
| Mobile (< 600px) | 1–2, based on card readability |

Do not force five columns when it makes titles, photos or prices too small. A two-column mobile grid is appropriate only when each card remains readable and tappable; use a single column for dense comparison or narrow screens.

---

## 9. Listing detail pages

Listing detail pages must build confidence and help a user take the correct next step.

### 9.1 Desktop layout

- Breadcrumb or back navigation, where useful.
- Clear title and location.
- Share and save actions.
- Strong image gallery.
- Main content column with details, amenities/specifications, description, map/location context and seller information.
- Contextual booking/enquiry/offer panel on the side where appropriate.
- Clear trust information with exact scope of checks.

### 9.2 Mobile layout

- Compact top bar with back, share and save actions.
- Image gallery sized for the viewport.
- Title, location, price and key attributes early in the page.
- Seller and verification information in a clear, accessible section.
- Main transaction action in a bottom sticky action bar when useful.
- Sticky controls must not obscure content or Android system navigation.

### 9.3 Context-specific action

The primary CTA must match the actual asset transaction:

- Accommodation: Check availability / Reserve / Request booking.
- Timed vehicle or equipment rental: Check dates / Request rental.
- Long-term rental: Request a viewing / Contact owner.
- Land or property sale: Enquire / Request viewing / Make an offer.
- Vehicle sale: Contact seller / Make an offer.

Never show “Book now” for an asset that uses an enquiry-led sales process.

### 9.4 Trust presentation

Display only evidence-backed labels. Examples:

- Identity checked.
- Business profile reviewed.
- Listing information reviewed.
- Documents submitted.
- Independent inspection completed.

Where a check has not been performed, say so or omit the label. A document upload is not equivalent to document verification. An identity check is not proof of land ownership.

---

## 10. Forms and listing creation

Forms should feel straightforward and guided, especially for sellers using mobile devices.

### 10.1 Form principles

- Use clear field labels above inputs.
- Use helpful examples and concise explanations.
- Mark required fields explicitly.
- Validate fields inline where appropriate.
- Preserve entered data after recoverable errors.
- Show upload progress and retry options.
- Avoid asking for information before it is needed.
- Group long listing forms into logical steps.
- Show progress and allow save-as-draft.
- Explain why sensitive information is requested.
- Do not use placeholder text as the only field label.

### 10.2 Category-specific listing flows

The form should adapt based on asset type and transaction intent.

Examples:

**Stays:** property type, guest capacity, bedrooms, bathrooms, amenities, availability, check-in/out details, pricing basis and house rules.

**Homes:** property type, bedrooms, bathrooms, size, furnishing, parking, amenities, sale/rental intent and relevant terms.

**Land:** plot size and unit, locality, land use, access, utilities, boundary/location data and documentation status. Do not claim verified ownership by default.

**Vehicles:** make, model, year, body type, transmission, fuel, mileage, condition, rental/sale intent and driver requirements.

**Equipment:** type, brand, model, operating condition, specifications, rental availability and delivery/collection terms.

### 10.3 Inputs and controls

- Input height: generally 48–52px on touch interfaces.
- Text area: comfortable line height and visible resize/expand behaviour where appropriate.
- Selects: clear selected value, searchable when the option set is large.
- Date pickers: readable, localized and usable on small screens.
- File upload: clear accepted formats, size constraints, progress and failure states.
- Error state: semantic danger colour, concise explanation and corrective action.
- Focus state: visible outline with adequate contrast; do not remove focus indicators.

---

## 11. Dashboards

The public marketplace and operational dashboards should share the same brand language but have different information density.

### 11.1 Customer workspace

Prioritize:

- Upcoming and previous bookings.
- Enquiries and offers.
- Saved listings.
- Messages.
- Transaction history.
- Profile and verification status.
- Notification preferences.

Use clear activity states and next steps. Avoid overwhelming customers with charts they do not need.

### 11.2 Seller workspace

Prioritize:

- Active, draft, pending and archived listings.
- New enquiries and unread messages.
- Upcoming bookings and requests.
- Offers and negotiation states.
- Listing performance.
- Verification tasks.
- Business/team management where permitted.

Use concise summary cards and actionable tables/lists. A seller should be able to find the next required action quickly.

### 11.3 Admin workspace

Admin screens may be denser than consumer screens, but must remain readable and consistent.

- Use clear page titles, filters, search, pagination and tables.
- Separate destructive actions visually and require confirmation.
- Show audit-relevant identity, timestamp and reason where permitted.
- Use status badges with text, not colour alone.
- Do not expose private identity or financial documents to roles that do not need access.
- Avoid decorative charts that do not support an operational decision.

---

## 12. Buttons, actions and interaction states

### 12.1 Button hierarchy

**Primary:** solid `brand-primary` with white text. Use for the main action in a screen or dialog.

**Secondary:** white or neutral surface with a subtle neutral border and dark text.

**Tertiary / ghost:** text or icon action with minimal chrome; use for secondary actions.

**Destructive:** semantic danger styling; use only for destructive operations.

**Icon button:** compact circular or rounded-square control with an accessible name and tooltip on desktop where relevant.

### 12.2 Button sizing

- Desktop standard height: 44–48px.
- Mobile/touch standard height: 48–52px.
- Small controls must still satisfy a minimum 44×44 CSS-pixel interactive target where practical.
- Do not place multiple equally prominent primary buttons side by side unless the decision genuinely has two equal paths.

### 12.3 States

Every interactive component must define:

- Default.
- Hover (web).
- Focus-visible.
- Pressed/active.
- Disabled.
- Loading.
- Success or error feedback where appropriate.

Loading buttons must prevent accidental duplicate submissions while providing feedback. Do not leave a control looking active if its action is unavailable.

### 12.4 Motion

- Use short, purposeful transitions, generally 140–220ms for small UI changes.
- Use slightly longer motion only for meaningful sheet, modal or page transitions.
- Avoid parallax, looping animation, excessive spring motion and attention-grabbing movement.
- Respect `prefers-reduced-motion` on web and the equivalent reduced-motion setting on Android.
- Motion must not delay user actions or hide important content.

---

## 13. Imagery and media art direction

Photography is a major part of the marketplace experience.

### 13.1 Image quality

- Prioritize genuine, clear, well-lit images of the actual asset.
- Use consistent image crops within category grids.
- Avoid heavy filters, oversaturation, excessive HDR and artificial-looking edits.
- Do not use generic stock images as if they represent a real listing.
- Do not generate illustrative photos that could be mistaken for a real property, plot or vehicle listing.
- Show a clear empty image state when no genuine photo has been provided.

### 13.2 Local relevance

For East African listings, use genuine local context where available. Avoid stereotypical or tokenistic imagery. Do not imply that a listing is in Mwanza, Dar es Salaam, Nairobi or another city merely because a generic image resembles that place.

### 13.3 Image galleries

- Keep controls obvious and accessible.
- Indicate the number of images where useful.
- Support swipe on touch devices and keyboard navigation on web.
- Provide a full-screen view without trapping keyboard or screen-reader users.
- Keep photo captions and alt text meaningful.
- Do not place important listing text only inside an image.

---

## 14. Icons and illustration

- Use one consistent icon family across the product, preferably Lucide with consistent stroke weight.
- Use simple, familiar metaphors for search, map, heart/save, home, land, car, calendar, inbox and profile.
- Keep icons visually balanced and generally 18–24px for standard controls.
- Avoid mixing filled, outlined, 3D and emoji icon styles.
- Use icons alongside labels for important or unfamiliar actions.
- Do not use an icon as the only indicator of a verification level, error or transaction status.
- Illustrations should be minimal, warm and functional, with restrained orange/red accents.
- Avoid overly playful space-themed illustrations in serious payment, land verification or legal workflows. The name SpaceCadet can have personality without making the product feel unserious.

---

## 15. Empty, loading, error and success states

Every major route and component must have a deliberate state design.

### 15.1 Empty states

Examples:

- No results match your filters.
- You have not saved any listings yet.
- No enquiries yet.
- No bookings yet.
- You have no active listings.

Each empty state should explain what is missing and provide a relevant next action. Do not use a large decorative illustration when a short message and button are more useful.

### 15.2 Loading states

- Use skeletons for listing grids and structured content where layout is known.
- Use clear progress indicators for file uploads and transaction processing.
- Avoid indefinite spinners with no context.
- Maintain the layout while content loads to reduce layout shifts.

### 15.3 Error states

- Explain the issue in ordinary language.
- State whether user input has been saved.
- Offer retry or a clear next step where possible.
- Never display stack traces, SQL details, provider secrets or raw internal errors.
- Do not imply payment failure if the provider status is still being reconciled; distinguish “processing” from “failed”.

### 15.4 Success states

- Confirm exactly what happened.
- Provide the relevant reference or next action where useful.
- For a booking, show the confirmed dates and status only after authoritative backend confirmation.
- For an enquiry, confirm that it was sent without implying the seller has accepted anything.

---

## 16. Responsive design standards

Use content-driven responsive layouts rather than relying only on device names.

Suggested breakpoints:

| Token | Width | Primary behaviour |
|---|---:|---|
| `sm` | 600px | Mobile to large mobile/tablet transition |
| `md` | 768px | Tablet layouts |
| `lg` | 1024px | Compact desktop layouts |
| `xl` | 1280px | Standard desktop layouts |
| `2xl` | 1536px | Wide desktop layouts and max-width control |

### Desktop

- Full category nav and pill search.
- Multi-column listing grid.
- Side-by-side listing information and booking/enquiry panel.
- Hover affordances and keyboard interactions.

### Tablet

- Condensed top navigation.
- Search may become a compact capsule or expandable panel.
- Two or three listing columns as available width permits.
- Side panels may become stacked sections.

### Mobile web

- Compact top app bar.
- Bottom navigation for key customer destinations.
- Search opens an intentional full-width panel or sheet.
- Filters use a sheet or dedicated page.
- One- or two-column listing grid based on readability.
- Sticky transaction action where it materially helps.

### Android application

- Use native-feeling screen navigation and system insets.
- Use bottom sheets for contextual filters and selection where appropriate.
- Use native camera, media picker, location and notification capabilities through supported APIs.
- Preserve the same brand tokens, typography hierarchy, component shapes and content language.
- Do not simply wrap the website in a WebView.
- Do not force web hover patterns into mobile interactions.

---

## 17. Web-to-Android design parity

The website and Android app must feel like two expressions of the same product.

### 17.1 Shared standards

Share or mirror consistently:

- Brand palette and semantic colours.
- Typography tokens.
- Spacing scale.
- Corner radii.
- Icon family.
- Button hierarchy.
- Form field styling.
- Listing card information hierarchy.
- Status labels and trust terminology.
- Price and currency presentation.
- Category terminology.
- Empty, loading, error and success language.

### 17.2 Platform-specific behaviour

Do not insist on identical layout when platform conventions differ.

- Web uses hover, pointer, keyboard shortcuts, URL navigation and desktop popovers where appropriate.
- Android uses touch-first controls, system back, native keyboard behaviour, permission prompts and bottom sheets where appropriate.
- Android status/navigation bars must use suitable light system-bar icon treatment on light surfaces.
- Avoid gesture conflicts with horizontal image galleries and bottom navigation.
- Handle keyboard resizing so forms and bottom actions remain usable.
- Support app links/deep links that open the relevant listing, profile or transaction screen.

### 17.3 Shared design tokens

Keep the source of truth for brand values in a shared token package or an equivalent documented single source. Map the tokens into CSS variables for web and theme constants for React Native. Do not maintain unrelated hand-entered colour values in each application.

---

## 18. Accessibility and inclusive design

Target WCAG 2.2 AA for the web experience and apply equivalent accessibility principles to Android.

Requirements:

- Sufficient text and non-text contrast.
- Visible focus indicators.
- Logical keyboard order.
- Semantic headings and landmarks.
- Accessible names for icon-only buttons.
- Labels and hints for form fields.
- Helpful error announcements.
- Screen-reader-compatible dialogs and sheets.
- Touch targets generally at least 44×44px; aim for 48dp on Android.
- Do not rely on colour alone for meaning.
- Support text scaling without clipped content.
- Respect reduced-motion settings.
- Provide alt text for meaningful listing images; decorative images should not create redundant announcements.

Do not claim compliance without testing representative pages and journeys with automated tools and manual keyboard/screen-reader checks.

---

## 19. Design token reference

The following CSS variables are the proposed web foundation. Keep them synchronized with Android theme values through the shared token source.

```css
:root {
  /* Brand */
  --sc-brand-orange-50: #FFF4EC;
  --sc-brand-orange-100: #FFE5D3;
  --sc-brand-orange-300: #FFAB72;
  --sc-brand-orange-500: #F97316;
  --sc-brand-orange-600: #E85D20;
  --sc-brand-red-50: #FFF0EF;
  --sc-brand-red-100: #FFDAD6;
  --sc-brand-red-400: #F36B62;
  --sc-brand-red-500: #E44745;
  --sc-brand-red-700: #B9362A;
  --sc-brand-primary: #C94326;
  --sc-brand-primary-hover: #AD351F;
  --sc-brand-gradient: linear-gradient(110deg, #E85D20 0%, #E44745 100%);

  /* Neutrals */
  --sc-neutral-0: #FFFFFF;
  --sc-neutral-25: #FCFBFA;
  --sc-neutral-50: #F8F7F5;
  --sc-neutral-100: #F1EFEC;
  --sc-neutral-200: #E7E4E0;
  --sc-neutral-300: #D6D1CB;
  --sc-neutral-500: #827C76;
  --sc-neutral-600: #68625D;
  --sc-neutral-700: #48433F;
  --sc-neutral-800: #302C29;
  --sc-neutral-900: #211E1C;

  /* Semantic */
  --sc-success: #16845B;
  --sc-success-soft: #EAF6F0;
  --sc-warning: #A96512;
  --sc-warning-soft: #FFF5E5;
  --sc-danger: #C43D3D;
  --sc-danger-soft: #FDEEEE;
  --sc-info: #356C9A;
  --sc-info-soft: #EDF5FB;

  /* Roles */
  --sc-page: var(--sc-neutral-0);
  --sc-surface: var(--sc-neutral-0);
  --sc-surface-muted: var(--sc-neutral-25);
  --sc-surface-subtle: var(--sc-neutral-50);
  --sc-text: var(--sc-neutral-900);
  --sc-text-secondary: var(--sc-neutral-600);
  --sc-text-muted: var(--sc-neutral-500);
  --sc-border: var(--sc-neutral-200);
  --sc-border-strong: var(--sc-neutral-300);
  --sc-focus: #245F9E;

  /* Typography */
  --sc-font-sans: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --sc-font-display: "Plus Jakarta Sans", "Inter", sans-serif;

  /* Radius */
  --sc-radius-xs: 6px;
  --sc-radius-sm: 10px;
  --sc-radius-md: 14px;
  --sc-radius-lg: 18px;
  --sc-radius-xl: 24px;
  --sc-radius-pill: 999px;

  /* Shadows */
  --sc-shadow-xs: 0 1px 2px rgba(33, 30, 28, 0.05);
  --sc-shadow-sm: 0 3px 10px rgba(33, 30, 28, 0.06);
  --sc-shadow-md: 0 8px 24px rgba(33, 30, 28, 0.10);
  --sc-shadow-overlay: 0 16px 48px rgba(33, 30, 28, 0.16);

  /* Layout */
  --sc-page-max: 1440px;
  --sc-page-gutter: 48px;
  --sc-control-height: 48px;
  --sc-control-height-touch: 50px;
}

@media (max-width: 767px) {
  :root {
    --sc-page-gutter: 16px;
  }
}
```

These values are design defaults, not permission to ignore contrast, context or platform-specific interaction requirements. Validate final component combinations in the actual application.

---

## 20. Component library expectations

Create or refine reusable components rather than styling each page independently.

At minimum, the component system should cover:

**Global:**
- `SCHeader`
- `SCCategoryNav`
- `SCSearchPill`
- `SCSearchPanel`
- `SCBottomNavigation`
- `SCFooter`

**Discovery:**
- `SCCategoryTile`
- `SCListingCard`
- `SCListingGrid`
- `SCFilterChip`
- `SCFilterBar`
- `SCFilterSheet`
- `SCMapResultsLayout`
- `SCEmptyState`

**Listing and transactions:**
- `SCImageGallery`
- `SCPriceDisplay`
- `SCAttributeList`
- `SCSellerSummary`
- `SCVerificationSummary`
- `SCBookingPanel`
- `SCEnquiryPanel`
- `SCOfferForm`
- `SCStatusTimeline`

**Forms and feedback:**
- `SCInput`
- `SCSelect`
- `SCDatePicker`
- `SCUploadField`
- `SCButton`
- `SCIconButton`
- `SCModal`
- `SCBottomSheet`
- `SCToast`
- `SCSkeleton`
- `SCAlert`

**Workspace:**
- `SCDashboardShell`
- `SCMetricCard`
- `SCDataTable`
- `SCStatusBadge`
- `SCActivityList`
- `SCPageHeader`

Use the codebase's existing component conventions where they are sound. Component names above describe responsibilities; they do not require a needless rewrite or exact naming change.

Each component should define variants, states, responsive behaviour, accessibility requirements and loading/empty/error behaviour. Avoid building a giant component with many unrelated boolean props.

---

## 21. Page-specific design requirements

### 21.1 Homepage

The homepage should immediately communicate what SpaceCadet offers and provide an effortless route into discovery.

Recommended order:

1. Header and category navigation.
2. Prominent pill-style search.
3. Concise headline and supporting value proposition, if needed; avoid duplicating the search message.
4. Category shortcuts.
5. Curated/relevant listing rows or grids based on real data.
6. Popular local areas or map discovery where supported by real inventory.
7. Seller acquisition section that explains how to list an asset.
8. Trust and support information.
9. Footer with country/language/support/legal links.

Do not fill empty categories with invented listings. If inventory is sparse, explain the category and encourage users to enquire or list an asset rather than showing fake content.

### 21.2 Search results

- Show the active search context and total result count when available.
- Keep category, location and filters easy to edit.
- Show useful result cards with clear price basis.
- Make map/list switching easy when maps are available.
- Preserve search context when navigating back from a listing.
- Show an actionable no-results state and nearby alternatives only when geographically valid.

### 21.3 Listing detail

- Clear title, location, price and key attributes.
- Strong image gallery.
- Real seller profile and scoped verification information.
- Category-specific details and terms.
- Clear booking, enquiry or offer CTA.
- Relevant cancellation, deposit or transaction information before commitment.
- Report listing action, discoverable but not visually dominant.

### 21.4 List an asset

- Explain the listing process in simple steps.
- Let users choose asset category and intent first.
- Show a tailored form rather than one generic mega-form.
- Support draft saving and return later.
- Make photo/document expectations clear.
- Preview the public listing before submission.
- Explain review or verification requirements honestly.

### 21.5 Dashboards

- Customer screens are task-oriented and calm.
- Seller screens emphasize leads, bookings, listings and next actions.
- Admin screens emphasize accuracy, queues, audit trails and operational efficiency.
- Avoid using identical layouts for all three roles if their tasks differ.

---

## 22. Content design and microcopy

The voice should be clear, friendly, confident and direct.

- Prefer plain English and natural Kiswahili localization when available.
- Avoid exaggerated marketing claims such as “100% verified” unless the claim is narrowly defined and genuinely supported.
- Explain pricing units and extra charges.
- Say “Request a viewing” rather than “Book” for an enquiry-led property sale.
- Say “Enquiry sent” rather than “Deal completed” after a message is submitted.
- Distinguish “Pending payment”, “Payment processing”, “Paid”, “Refund pending” and “Refunded”.
- Use clear dates, local time and currency formats.
- Avoid developer terminology in customer-facing messages.
- Keep errors actionable and non-accusatory.

---

## 23. Android-specific implementation notes

The Android app must use the same visual language but be built as a native-feeling React Native experience.

- Use shared brand tokens mapped into React Native theme values.
- Use safe-area insets for status bar, gesture navigation and edge-to-edge layouts.
- Use native text inputs and keyboard handling; ensure focused fields are not obscured.
- Use native date, camera and media selection capabilities where appropriate.
- Request permissions just in time and explain why they are needed.
- Show upload progress and handle interrupted uploads.
- Support deep links into listing and transaction routes.
- Use Android back behaviour consistently.
- Make touch targets comfortably sized.
- Avoid web-only hover interactions.
- Keep scroll performance smooth in listing grids and photo galleries.
- Do not preload full-resolution galleries on low-bandwidth connections.
- Respect Android font scaling and accessibility settings.
- Use push notifications sparingly and link each notification to a meaningful destination.

A direct APK download is a distribution method, not a visual design pattern. The APK must be signed, versioned and distributed through an official trusted channel. The app must never request unnecessary permissions.

---

## 24. Performance and low-bandwidth visual behaviour

Premium design must not come at the expense of real-world performance.

- Prefer optimized responsive images and modern formats where supported.
- Reserve image dimensions to prevent layout shifts.
- Lazy-load below-the-fold media.
- Avoid autoplaying large videos.
- Keep font loading efficient and provide fallbacks.
- Use skeletons that match final component geometry.
- Avoid large animated backgrounds and heavy visual libraries.
- Provide a useful experience when map tiles or external media are unavailable.
- Keep listing information readable even if images fail to load.
- Avoid loading several large overlays or carousels on the initial viewport.
- Measure performance on representative mid-range Android devices and constrained mobile connections.

---

## 25. Design QA and acceptance checklist

A design change is not complete until it has been reviewed against the following checklist.

### Visual consistency
- [ ] Uses the approved SpaceCadet brand and neutral palette.
- [ ] Uses consistent typography, spacing and radii.
- [ ] Does not introduce arbitrary gradients, shadows or colours.
- [ ] Matches the established component patterns.
- [ ] Maintains clear hierarchy and appropriate whitespace.

### Desktop web
- [ ] Header, category pills and search work at common desktop sizes.
- [ ] Listing grids align and remain readable.
- [ ] Menus, popovers and dialogs work with mouse and keyboard.
- [ ] Sticky elements do not obscure content.
- [ ] Hover and focus states are visible and coherent.

### Mobile web
- [ ] No horizontal overflow.
- [ ] Navigation is touch-friendly.
- [ ] Search and filters are easy to use.
- [ ] Cards, forms and galleries fit small screens.
- [ ] Sticky actions do not overlap browser controls or content.

### Android
- [ ] Status and navigation bars are handled correctly.
- [ ] Bottom navigation respects system insets.
- [ ] Keyboard does not obscure fields or actions.
- [ ] Back navigation behaves predictably.
- [ ] Touch targets and text scaling are adequate.
- [ ] Camera, media, location and notification flows request permissions appropriately.
- [ ] Listing screens perform acceptably on mid-range devices.

### Accessibility
- [ ] Contrast meets WCAG 2.2 AA where applicable.
- [ ] Keyboard focus is visible.
- [ ] Icon-only controls have accessible names.
- [ ] Forms have labels and useful error messages.
- [ ] Screen-reader semantics are meaningful.
- [ ] Reduced-motion settings are respected.

### Functional honesty
- [ ] Every visible action works.
- [ ] Loading, empty, success and error states are handled.
- [ ] Prices and units are unambiguous.
- [ ] Verification labels state only what has been checked.
- [ ] No fake listings, ratings, availability or transaction statuses are shown.

---

## 26. Instructions to the implementation agent

When applying this design profile to the existing SpaceCadet codebase:

1. Read this file and `SPEC.md` before making UI changes.
2. Audit the existing design system and identify reusable components.
3. Preserve functional behaviour and avoid unnecessary rewrites.
4. Establish the shared tokens before restyling individual pages.
5. Implement the global header, category navigation and pill search consistently across relevant web pages.
6. Apply the same design language to listing cards, search results, listing details, forms and dashboards.
7. Map the same tokens and component principles into the Expo/React Native Android application.
8. Do not build the Android app as a WebView of the website.
9. Prioritize the homepage, search/discovery, listing detail, listing creation, customer workspace and seller workspace.
10. Keep admin functionality visually consistent but optimize it for operational density.
11. Test wide desktop, laptop, tablet and small Android screen sizes.
12. Test real loading, empty, error and success states.
13. Do not claim design parity until both web and Android have been inspected.
14. Document any places where the existing architecture prevents the intended design from being implemented cleanly.
15. Update screenshots or visual regression references where the repository already supports them.

### Required implementation outcome

The finished product should feel like one coherent SpaceCadet brand across web and Android: premium, light, spacious, image-led, easy to navigate, unmistakably orange-to-red, and serious enough for customers to transact around valuable assets.

The desired inspiration is the clarity and confidence of a leading hospitality marketplace, not a pixel-for-pixel imitation of another company's product.

**Design principle to remember: SpaceCadet should feel effortless to explore and trustworthy to transact on.**
