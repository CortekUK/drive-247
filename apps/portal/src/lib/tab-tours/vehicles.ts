/**
 * The Vehicles tab tour: six topics, in the order an operator meets them.
 *
 *   1 fleet     the list page: graph, card, search, filters, rows, statuses, export
 *   2 add       the Add Vehicle form, opened by the tour itself
 *   3 record    opening a car: its name and status, the three tabs, the menu, back
 *   4 details   photos, price, the car, pickup, and the three folded parts
 *   5 bookings  who has it and when, blocking dates, pausing
 *   6 money     what it brought in and cost, its expenses
 *
 * Topics 3 to 6 open a real car: the first one the list has drawn (see
 * `readSampleIds`). With no car yet they show as locked in the menu.
 *
 * Record anchors are `data-tour` markers in `components/vehicles-v2`. Each one
 * exists only on its own tab, so a step never lands on the tab the tour is
 * leaving. The tour never opens the page's windows or its ⋯ menu: it points at
 * the button and says what is in there.
 */

import type { TourStep } from '@/lib/first-rental-tour';
import { recordRoute, type TabTour, type TabTourTopic } from './index';

/** The list page's own heading: the last resort under every list step. */
const LIST_HEADING = ['[data-slot="sidebar-inset"] h1', 'main h1'] as const;
/** The top of a car's page, on every tab: the last resort under its steps. */
const HEAD = '[data-tour="vehicle-head"]';
/**
 * The open tab's own name: the last resort for a step inside a tab. HEAD is on every
 * tab, so it would be found on the tab the tour is leaving, before the right one opens.
 */
const openTab = (tab: string) => `[data-tour="vehicle-tabs"] [id$="-trigger-${tab}"][data-state="active"]`;
/** A step on a car's page. Folded parts stay folded: opening one makes it taller than the screen mid-step. */
const at = (tab: 'details' | 'bookings' | 'money'): Pick<TourStep, 'route' | 'routeFor' | 'requires'> => ({
  route: '/vehicles',
  routeFor: (ctx) => recordRoute(ctx.sampleIds?.vehicleId, '/vehicles', `tab=${tab}`),
  requires: { record: 'vehicleId' },
});

const ADD_DIALOG = '[data-tour="add-vehicle-dialog"]';
const OPEN_ADD = {
  trigger: ['[data-tour="add-vehicle"] button', '[data-tour="vehicles-empty"] button'],
  dialog: ADD_DIALOG,
} as const;
const NEEDS_CAR = { record: 'vehicleId' } as const;
const NEEDS_CAR_TEXT = 'Add your first vehicle to open this topic.';

const fleet: TabTourTopic = {
  id: 'vehicles.fleet',
  title: 'Your fleet at a glance',
  summary: 'The list page: the graph, finding a vehicle, and what each status means.',
  steps: [
    {
      id: 'vehicles.fleet.chart',
      label: 'Cars on rent',
      title: 'How busy your fleet is',
      body: 'This graph counts your vehicles out on rent. The big number is today, and the line shows the period you pick, with the one before it dotted.',
      route: '/vehicles',
      anchors: ['[data-tour="vehicles-chart"]', '[data-tour="fleet-overview"]', ...LIST_HEADING],
      side: 'bottom',
      requires: { record: 'vehicleId' },
    },
    {
      id: 'vehicles.fleet.card',
      label: 'The card',
      title: 'One idea at a time',
      body: 'The card beside the graph points you to one place worth a look for your fleet. Open takes you straight there.',
      route: '/vehicles',
      anchors: ['[data-tour="vehicles-featured"]'],
      side: 'bottom',
      requires: { record: 'vehicleId' },
    },
    {
      id: 'vehicles.fleet.search',
      label: 'Search',
      title: 'Find a vehicle fast',
      body: 'I search this list by plate, make, model and color as you type. Clear the box to see every vehicle again.',
      route: '/vehicles',
      anchors: ['input[aria-label="Search vehicles…"]', 'button[aria-label="Search this page"]'],
      mobileAnchors: ['[data-mobile-tab-bar] button[aria-label="Search"]', 'button[aria-label="Search this page"]'],
      mobileBody: 'Search is at the bottom. Here it finds vehicles by plate, make, model or color, and the filter button beside the box narrows by status, make, year and profit.',
      side: 'bottom',
      requires: { record: 'vehicleId' },
    },
    {
      id: 'vehicles.fleet.filters',
      label: 'Filters',
      title: 'Narrow it down',
      body: 'Filters turn the graph over to show status, make, year and profit. The graph then counts only the vehicles you filtered to.',
      route: '/vehicles',
      anchors: ['button[aria-label="Show filters"]', 'button[aria-label="Hide filters"]'],
      side: 'bottom',
      // On a phone the filter button only shows once search is open; the search step covers it.
      requires: { record: 'vehicleId', desktop: true },
    },
    {
      id: 'vehicles.fleet.row',
      label: 'A vehicle',
      title: 'Each row is one vehicle',
      body: 'Its photo, name and plate, what it costs a day, and its status. Press anywhere on the row to open it. The newest are first.',
      route: '/vehicles',
      anchors: ['[data-tour="vehicle-row"]'],
      side: 'bottom',
      requires: { record: 'vehicleId' },
    },
    {
      id: 'vehicles.fleet.status',
      label: 'Status',
      title: 'What the status means',
      body: 'Available can be booked. Rented is out now, and Reserved is booked but not picked up yet. Not on website, Paused and Unavailable mean customers cannot see or book it.',
      route: '/vehicles',
      anchors: ['[data-tour="vehicle-row"]'],
      side: 'bottom',
      requires: { record: 'vehicleId' },
      notes: [{ text: 'Open the vehicle and press its status to see why.' }],
    },
    {
      id: 'vehicles.fleet.export',
      label: 'Export',
      title: 'Take the list with you',
      body: 'This downloads the list as a spreadsheet, with any search or filters you have on.',
      route: '/vehicles',
      anchors: ['button[aria-label="Export CSV"]'],
      side: 'bottom',
      requires: { record: 'vehicleId' },
    },
    // An empty fleet: the page is one teaching card, so the topic teaches from it.
    {
      id: 'vehicles.fleet.empty-first',
      label: 'The first vehicle',
      title: 'Start with one real vehicle',
      body: 'Use the vehicle you actually mean to rent, not a test one. What you put on it is what customers see and pay on your booking site.',
      route: '/vehicles',
      anchors: ['[data-tour="vehicles-empty"] h3', ...LIST_HEADING],
      side: 'bottom',
      requires: { noRecord: 'vehicleId' },
    },
    {
      id: 'vehicles.fleet.empty-holds',
      label: 'One record',
      title: 'One vehicle, everything about it',
      body: 'Photos, prices, the dates it cannot be booked, its papers and what it earns. A few answers create it, and the rest waits on its own page.',
      route: '/vehicles',
      anchors: ['[data-tour="vehicles-empty-points"]', '[data-tour="vehicles-empty"]', ...LIST_HEADING],
      side: 'bottom',
      requires: { noRecord: 'vehicleId' },
    },
    {
      id: 'vehicles.fleet.empty-later',
      label: 'When it fills',
      title: 'What this page becomes',
      body: 'Once you have vehicles, this page shows how many are out on rent, a search, filters and one row per vehicle. I will walk you through it then.',
      route: '/vehicles',
      anchors: ['[data-tour="vehicles-empty"]', ...LIST_HEADING],
      side: 'bottom',
      requires: { noRecord: 'vehicleId' },
    },
  ],
};

const add: TabTourTopic = {
  id: 'vehicles.add',
  title: 'Adding a vehicle',
  summary: 'The Add Vehicle form, screen by screen. I open it for you.',
  steps: [
    {
      id: 'vehicles.add.button',
      label: 'Add Vehicle',
      title: 'Adding starts here',
      body: 'Add Vehicle opens a short form with one question per screen. I will open it now so you can see it.',
      route: '/vehicles',
      anchors: ['[data-tour="add-vehicle"]', '[data-tour="vehicles-empty"] button'],
      side: 'bottom',
      requires: { tab: 'vehicles', edit: true },
    },
    {
      id: 'vehicles.add.basics',
      label: 'The vehicle',
      title: 'The basics first',
      body: 'Make, model, year and color. I use them to look up what vehicles like this rent for, and suggest a price later in the form.',
      route: '/vehicles',
      anchors: ['[data-tour="add-vehicle-fields"]', ADD_DIALOG],
      side: 'top',
      opens: OPEN_ADD,
      requires: { tab: 'vehicles', edit: true },
    },
    {
      id: 'vehicles.add.dots',
      label: 'Screens',
      title: 'Eleven short screens',
      body: 'These dots are the screens. Next checks the one you are on before moving, and Back keeps everything you typed.',
      route: '/vehicles',
      anchors: [`${ADD_DIALOG} ol[aria-label^="Step "]`, ADD_DIALOG],
      side: 'top',
      opens: OPEN_ADD,
      requires: { tab: 'vehicles', edit: true },
    },
    {
      id: 'vehicles.add.middle',
      label: 'What it asks',
      title: 'What the next screens ask',
      body: 'Plate and VIN, how you got it, your three rates, mileage, which hire lengths you offer, due dates, paperwork, keys, and a line for your booking site.',
      route: '/vehicles',
      anchors: [`${ADD_DIALOG} h3`, ADD_DIALOG],
      side: 'bottom',
      opens: OPEN_ADD,
      requires: { tab: 'vehicles', edit: true },
      notes: [{ text: 'A screen only needs its required fields to move on. Anything else can wait for the vehicle’s own page.' }],
    },
    {
      id: 'vehicles.add.photos',
      label: 'Photos',
      title: 'Photos come last',
      body: 'The form will not save without at least one photo. The first one becomes the cover on your booking site.',
      route: '/vehicles',
      anchors: [`${ADD_DIALOG} ol[aria-label^="Step "]`, ADD_DIALOG],
      side: 'top',
      opens: OPEN_ADD,
      requires: { tab: 'vehicles', edit: true },
    },
    {
      id: 'vehicles.add.done',
      label: 'Added',
      title: 'When it is in',
      body: 'I tell you if anything still stops it being rented, like a missing price. Open it to finish, or add the next vehicle straight away.',
      route: '/vehicles',
      anchors: [ADD_DIALOG],
      side: 'center',
      opens: OPEN_ADD,
      requires: { tab: 'vehicles', edit: true },
    },
  ],
};

const record: TabTourTopic = {
  id: 'vehicles.record',
  title: 'Opening a vehicle',
  summary: 'Its name and status, the three tabs, and the menu.',
  requires: NEEDS_CAR,
  unavailableText: NEEDS_CAR_TEXT,
  steps: [
    {
      id: 'vehicles.record.top',
      label: 'Status',
      title: 'Its status',
      body: 'Press the status to see what it means, and why customers cannot see the vehicle when they cannot. If something is wrong, a coloured line under the name says so.',
      ...at('details'),
      anchors: ['[data-tour="vehicle-status"]', HEAD],
      side: 'bottom',
    },
    {
      id: 'vehicles.record.tabs',
      label: 'Three tabs',
      title: 'Details, Bookings, Money',
      body: 'Details is what it is and what it costs, Bookings is who has it and when, and Money is what it earned and cost you.',
      ...at('details'),
      anchors: ['[data-tour="vehicle-tabs"]', HEAD],
      side: 'bottom',
    },
    {
      id: 'vehicles.record.saves',
      label: 'Editing',
      title: 'Nothing changes until you save',
      body: 'Every part is plain text. Press Edit to change it, then Save. Cancel leaves it as it was.',
      ...at('details'),
      anchors: ['[data-tour="vehicle-price"]', openTab('details')],
      side: 'bottom',
    },
    {
      id: 'vehicles.record.menu',
      label: 'More',
      title: 'The smaller things',
      body: 'This menu has everything that happened to the vehicle, your website, and Retire for when you sell it. Retiring takes it off your fleet, and nothing is deleted.',
      ...at('details'),
      anchors: ['[data-tour="vehicle-menu"]', HEAD],
      side: 'bottom',
    },
    {
      id: 'vehicles.record.back',
      label: 'Back',
      title: 'Back to the list',
      body: 'This arrow takes you back to all your vehicles.',
      ...at('details'),
      anchors: ['[data-tour="vehicle-back"]', HEAD],
      side: 'bottom',
    },
  ],
};

const details: TabTourTopic = {
  id: 'vehicles.details',
  title: 'The Details tab',
  summary: 'Photos, price, the vehicle, pickup, and the parts you use less.',
  requires: NEEDS_CAR,
  unavailableText: NEEDS_CAR_TEXT,
  steps: [
    {
      id: 'vehicles.details.photos',
      label: 'Photos',
      title: 'The first photo is the cover',
      body: 'Customers see it first on your website. Add takes several photos at once, and Make cover moves another one to the front.',
      ...at('details'),
      anchors: ['[data-tour="vehicle-photos"]', openTab('details')],
      side: 'bottom',
    },
    {
      id: 'vehicles.details.price',
      label: 'Price',
      title: 'What it costs',
      body: 'The price for a day, a week and a month, the deposit, and how far they can drive. Turn a length off and customers cannot book it.',
      ...at('details'),
      anchors: ['[data-tour="vehicle-price"]', openTab('details')],
      side: 'bottom',
      notes: [{ text: 'The deposit is held on the customer’s card. It is not a charge.' }],
    },
    {
      id: 'vehicles.details.car',
      label: 'The vehicle',
      title: 'What it is',
      body: 'Color, fuel, class and VIN. The description sits under the photos on your website.',
      ...at('details'),
      anchors: ['[data-tour="vehicle-car"]', openTab('details')],
      side: 'bottom',
    },
    {
      id: 'vehicles.details.pickup',
      label: 'Pickup',
      title: 'Where it is collected',
      body: 'The place it is kept, and the lockbox if the customer collects on their own. I send them the code and where to find the box.',
      ...at('details'),
      anchors: ['[data-tour="vehicle-pickup"]', openTab('details')],
      side: 'bottom',
    },
    {
      id: 'vehicles.details.extras',
      label: 'Extra prices',
      title: 'Weekends, holidays and extras',
      body: 'Press this to open it. Offer extras like a child seat, charge more on weekends and holidays, or set a price for one day.',
      ...at('details'),
      anchors: ['[data-tour="vehicle-extras"] > button', openTab('details')],
      side: 'top',
    },
    {
      id: 'vehicles.details.service',
      label: 'Service',
      title: 'Service, papers and keys',
      body: 'Press this to open it. Registration and inspection dates, services, the spare key, and files like the title.',
      ...at('details'),
      anchors: ['[data-tour="vehicle-service"] > button', openTab('details')],
      side: 'top',
      notes: [{ text: 'An expired registration or inspection takes the vehicle off your website.' }],
    },
    {
      id: 'vehicles.details.google',
      label: 'Google',
      title: 'What Google shows',
      body: 'Press this to open it. The title and text Google shows for this vehicle. Leave it empty and I write it for you.',
      ...at('details'),
      anchors: ['[data-tour="vehicle-google"] > button', openTab('details')],
      side: 'top',
    },
  ],
};

const bookings: TabTourTopic = {
  id: 'vehicles.bookings',
  title: 'The Bookings tab',
  summary: 'Who has it and when, blocking dates, and pausing.',
  requires: NEEDS_CAR,
  unavailableText: NEEDS_CAR_TEXT,
  steps: [
    {
      id: 'vehicles.bookings.buttons',
      label: 'Block or pause',
      title: 'Stop bookings',
      body: 'Block dates stops bookings on the days you pick. Pause takes the vehicle off your website until you resume it.',
      ...at('bookings'),
      anchors: ['[data-tour="vehicle-booking-buttons"]', openTab('bookings')],
      side: 'bottom',
    },
    {
      id: 'vehicles.bookings.rentals',
      label: 'Bookings',
      title: 'Who has it, and when',
      body: 'Whoever has it now is first, then who is next, then the past. Press one to open that rental.',
      ...at('bookings'),
      anchors: ['[data-tour="vehicle-rentals"]', openTab('bookings')],
      side: 'bottom',
    },
  ],
};

const money: TabTourTopic = {
  id: 'vehicles.money',
  title: 'The Money tab',
  summary: 'What it brought in, what it cost, and its expenses.',
  requires: NEEDS_CAR,
  unavailableText: NEEDS_CAR_TEXT,
  steps: [
    {
      id: 'vehicles.money.totals',
      label: 'Totals',
      title: 'Is it ahead?',
      body: 'What it brought in, what it cost you, and the difference.',
      ...at('money'),
      anchors: ['[data-tour="vehicle-totals"]', openTab('money')],
      side: 'bottom',
    },
    {
      id: 'vehicles.money.cost',
      label: 'What it cost',
      title: 'What you paid for it',
      body: 'How you got it, and the price or the payments. It counts in the cost.',
      ...at('money'),
      anchors: ['[data-tour="vehicle-cost"]', openTab('money')],
      side: 'bottom',
    },
    {
      id: 'vehicles.money.expenses',
      label: 'Expenses',
      title: 'Everything else you spend',
      body: 'Repairs, tires, cleaning. Add each one here and it counts in the cost.',
      ...at('money'),
      anchors: ['[data-tour="vehicle-expenses"]', openTab('money')],
      side: 'bottom',
    },
  ],
};

export const VEHICLES_TAB_TOUR: TabTour = {
  id: 'vehicles',
  label: 'Vehicles',
  homeRoute: '/vehicles',
  emptyMessage:
    'There is not enough of this tab open to you to walk through. A head admin can widen your access to Vehicles.',
  topics: [fleet, add, record, details, bookings, money],
};
