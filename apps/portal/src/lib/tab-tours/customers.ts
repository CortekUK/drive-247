/**
 * The Customers tab tour: eight topics, in the order an operator meets them.
 *
 *   1 list          the list page: graph, card, search, filters, rows, columns, export
 *   2 add           the Add Customer form, opened by the tour itself
 *   3 arrive        other ways in: the booking site, the invite link, CSV import
 *   4 record        opening a customer: the top, the three tabs, messages, back
 *   5 details       contact, license, files, more details, and the ID check
 *   6 rentals       their bookings and what staff thought of them
 *   7 money         what they owe, collecting, every charge, statement, fines
 *   8 standing      blocking from the list, and the menu on their page
 *
 * Topics 4 to 8 open a real customer: the first one the list has drawn (see
 * `readSampleIds`). With no customer yet they show as locked in the menu.
 *
 * Record anchors are `data-tour` markers in `components/customers-v2/customer-detail`.
 * Each one exists only on its own tab, so a step never lands on the tab the
 * tour is leaving. The tour never opens the page's windows or its ⋯ menu: it
 * points at the button and says what is in there.
 */

import type { TourStep } from '@/lib/first-rental-tour';
import { recordRoute, type TabTour, type TabTourTopic } from './index';

/** The list page's own heading: the last resort under every list step. */
const LIST_HEADING = ['[data-slot="sidebar-inset"] h1', 'main h1'] as const;
const CHART = '[data-tour="customers-chart"]';
const ROW = '[data-tour="customer-row"]';
/** The box a tab draws when it holds nothing yet: "No rentals yet". Its own tab's box, not the one being left. */
const emptyIn = (tab: string) => `[id$="-content-${tab}"] [data-tour="customer-empty"]`;
/** The top of a customer's page, on every tab: the last resort under its steps. */
const HEAD = '[data-tour="customer-head"]';
/**
 * The open tab's own name: the last resort for a step inside a tab. HEAD is on every
 * tab, so it would be found on the tab the tour is leaving, before the right one opens.
 */
const openTab = (tab: string) => `[data-tour="customer-tabs"] [id$="-trigger-${tab}"][data-state="active"]`;
/** A step on a customer's page. Folded parts stay folded: opening one makes it taller than the screen mid-step. */
const at = (tab: 'details' | 'rentals' | 'money'): Pick<TourStep, 'route' | 'routeFor' | 'requires'> => ({
  route: '/customers',
  routeFor: (ctx) => recordRoute(ctx.sampleIds?.customerId, '/customers', `tab=${tab}`),
  requires: { record: 'customerId' },
});

const ADD_DIALOG = '[data-tour="add-customer-dialog"]';
const OPEN_ADD = {
  trigger: ['[data-tour="add-customer"]', '[data-tour="customers-empty"] button'],
  dialog: ADD_DIALOG,
} as const;
const INVITE_DIALOG = '[data-tour="invite-link-dialog"]';
const OPEN_INVITE = {
  trigger: ['[data-tour="customer-invite"]'],
  dialog: INVITE_DIALOG,
} as const;
const CAN_EDIT = { tab: 'customers', edit: true } as const;
const NEEDS_CUSTOMER = { record: 'customerId' } as const;
const NEEDS_CUSTOMER_TEXT = 'Add your first customer to open this topic.';

const list: TabTourTopic = {
  id: 'customers.list',
  title: 'Your customers at a glance',
  summary: 'The list page: the graph, finding someone, and what each column says.',
  steps: [
    {
      id: 'customers.list.chart',
      label: 'New customers',
      title: 'Who joined, and when',
      body: 'This graph counts new customers on the day they were added, with how many of them are verified as a second line. The period before is dotted behind it.',
      route: '/customers',
      anchors: [CHART, '[data-tour="customers-stats"]', ...LIST_HEADING],
      side: 'bottom',
      requires: { record: 'customerId' },
      notes: [{ text: 'Blocked customers are left out of the list and the graph, unless you filter for them.' }],
    },
    {
      id: 'customers.list.card',
      label: 'The card',
      title: 'One shortcut at a time',
      body: 'The card beside the graph shows one useful door, like your invite link: customers fill in their own details from it.',
      route: '/customers',
      anchors: ['[data-tour="customers-featured"]'],
      side: 'bottom',
      requires: { record: 'customerId' },
    },
    {
      id: 'customers.list.search',
      label: 'Search',
      title: 'Find someone fast',
      body: 'I search this list by name, email and phone as you type. Clear the box to see everyone again.',
      route: '/customers',
      anchors: ['input[aria-label="Search customers…"]', 'button[aria-label="Search this page"]'],
      mobileAnchors: ['[data-mobile-tab-bar] button[aria-label="Search"]', 'button[aria-label="Search this page"]'],
      mobileBody: 'Search is at the bottom. Here it finds customers by name, email or phone, and the filter button beside the box narrows the list by status, or shows the people you have blocked.',
      side: 'bottom',
      requires: { record: 'customerId' },
    },
    {
      id: 'customers.list.filters',
      label: 'Filters',
      title: 'Narrow it down',
      body: 'Filters turn the graph over. Pick a status (Active, Inactive or Rejected), and the graph and list show only those customers. Blocked shows the people you have blocked.',
      route: '/customers',
      anchors: ['button[aria-label="Show filters"]', 'button[aria-label="Hide filters"]'],
      side: 'bottom',
      // On a phone the filter button only shows once search is open; the search step covers it.
      requires: { record: 'customerId', desktop: true },
    },
    {
      id: 'customers.list.row',
      label: 'A customer',
      title: 'Each row is one person',
      body: 'Newest customers come first. Click anywhere on a row to open their page.',
      route: '/customers',
      anchors: [ROW],
      side: 'bottom',
      requires: { record: 'customerId' },
      notes: [{ text: 'Rejected or Inactive beside a name is their account status. A small shield means an emergency contact is on file.' }],
    },
    {
      id: 'customers.list.columns',
      label: 'Columns',
      title: 'What the columns say',
      body: 'Verification says whether their ID has been checked. Press it to check someone.',
      route: '/customers',
      anchors: ['thead:has([data-tour="customers-verified-column"])', ROW],
      // On a phone the column is off to the right, so the step swipes to its heading.
      mobileAnchors: ['[data-tour="customers-verified-column"]', ROW],
      side: 'bottom',
      requires: { record: 'customerId' },
      notes: [{ text: 'What each word means is in the topic about their details.' }],
    },
    {
      id: 'customers.list.export',
      label: 'Export',
      title: 'Take the list with you',
      body: 'This downloads the customers you are looking at as a spreadsheet, with search and filters applied. Phone and balance are in it too.',
      route: '/customers',
      anchors: ['button[aria-label="Export CSV"]'],
      side: 'bottom',
      requires: { record: 'customerId' },
    },
    // No customers yet: the page is one teaching card, so the topic teaches from it.
    {
      id: 'customers.list.empty-what',
      label: 'One record',
      title: 'Everyone who rents from you',
      body: 'Each customer has one record: their details, their license check, every rental and every payment.',
      route: '/customers',
      anchors: ['[data-tour="customers-empty-points"]', '[data-tour="customers-empty"]', ...LIST_HEADING],
      side: 'bottom',
      requires: { noRecord: 'customerId' },
    },
    {
      id: 'customers.list.empty-later',
      label: 'When it fills',
      title: 'Most of them add themselves',
      body: 'Anyone who books on your booking site lands here on their own. Add someone by hand for a walk-in or a phone booking.',
      route: '/customers',
      anchors: ['[data-tour="customers-empty"] button', ...LIST_HEADING],
      side: 'bottom',
      requires: { noRecord: 'customerId' },
    },
  ],
};

const add: TabTourTopic = {
  id: 'customers.add',
  title: 'Adding a customer',
  summary: 'The Add Customer form, screen by screen. I open it for you.',
  steps: [
    {
      id: 'customers.add.button',
      label: 'Add Customer',
      title: 'Adding starts here',
      body: 'Add Customer opens a short form with one question per screen. I will open it now so you can see it.',
      route: '/customers',
      anchors: ['[data-tour="add-customer"]', '[data-tour="customers-empty"] button'],
      side: 'bottom',
      requires: CAN_EDIT,
    },
    {
      id: 'customers.add.who',
      label: 'Who',
      title: 'Who is renting',
      body: 'Their full name and date of birth, as on their license. I refuse a birth date that makes them younger than the age you rent to, or 21 if you have not set one.',
      route: '/customers',
      anchors: ['[data-tour="add-customer-fields"]', ADD_DIALOG],
      side: 'top',
      opens: OPEN_ADD,
      requires: CAN_EDIT,
    },
    {
      id: 'customers.add.dots',
      label: 'Screens',
      title: 'Four short screens',
      body: 'These dots are the screens. Next checks the one you are on before moving, and Back keeps everything you typed.',
      route: '/customers',
      anchors: [`${ADD_DIALOG} ol[aria-label^="Step "]`, ADD_DIALOG],
      side: 'top',
      opens: OPEN_ADD,
      requires: CAN_EDIT,
    },
    {
      id: 'customers.add.contact',
      label: 'Contact',
      title: 'Their email is how they sign in',
      body: 'Next comes their email, which I need: I send them a temporary password so they can sign in to your booking site. A phone number is optional.',
      route: '/customers',
      anchors: [`${ADD_DIALOG} button[type="submit"]`, ADD_DIALOG],
      side: 'top',
      opens: OPEN_ADD,
      requires: CAN_EDIT,
    },
    {
      id: 'customers.add.extras',
      label: 'The rest',
      title: 'Status, gig work, emergency contact',
      body: 'Then Active or Inactive, and whether they drive for a gig platform. The last screen is an emergency contact, and it is optional.',
      route: '/customers',
      anchors: [`${ADD_DIALOG} ol[aria-label^="Step "]`, ADD_DIALOG],
      side: 'top',
      opens: OPEN_ADD,
      requires: CAN_EDIT,
      notes: [{ text: 'For a gig driver I ask for their proof straight after saving.' }],
    },
    {
      id: 'customers.add.verify',
      label: 'Check their ID',
      title: 'Then I offer the ID check',
      body: 'Once they are added, I can check their ID straight away: show a QR code if they are with you, or email them the link. You can also leave it for later.',
      route: '/customers',
      anchors: [ADD_DIALOG],
      side: 'center',
      opens: OPEN_ADD,
      requires: CAN_EDIT,
    },
  ],
};

const arrive: TabTourTopic = {
  id: 'customers.arrive',
  title: 'Other ways customers arrive',
  summary: 'Bookings on your site, a sign-up link, and importing a list.',
  steps: [
    {
      id: 'customers.arrive.site',
      label: 'Your booking site',
      title: 'Most customers add themselves',
      body: 'Anyone who books on your booking site is added to this list on their own. The form is for walk-ins and phone bookings.',
      route: '/customers',
      anchors: [CHART, ...LIST_HEADING],
      side: 'bottom',
    },
    {
      id: 'customers.arrive.invite',
      label: 'Invite link',
      title: 'Let them sign themselves up',
      body: 'Invite link makes a sign-up link. They type their own details and verify their own ID. I will open it now.',
      route: '/customers',
      anchors: ['[data-tour="customer-invite"]'],
      side: 'bottom',
      requires: CAN_EDIT,
    },
    {
      id: 'customers.arrive.link',
      label: 'The link',
      title: 'What the link does',
      body: 'It opens a short form on your booking site. Each link signs up one customer and works for 7 days.',
      route: '/customers',
      anchors: [`${INVITE_DIALOG} h3`, INVITE_DIALOG],
      side: 'bottom',
      opens: OPEN_INVITE,
      requires: CAN_EDIT,
    },
    {
      id: 'customers.arrive.make',
      label: 'Make the link',
      title: 'Make it, then send it',
      body: 'Make the link creates it, and you copy it from here to send however you like. Links you made earlier keep working until they are used or expire.',
      route: '/customers',
      anchors: ['[data-tour="invite-link-make"]', INVITE_DIALOG],
      side: 'top',
      opens: OPEN_INVITE,
      requires: CAN_EDIT,
    },
    {
      id: 'customers.arrive.import',
      label: 'Import CSV',
      title: 'Bring a list you already have',
      body: 'Import CSV adds many customers at once from a spreadsheet, so you do not type them in one by one. Your columns can have any names: you match the ones I do not recognise.',
      route: '/customers',
      anchors: ['button[aria-label="Import CSV"]'],
      side: 'bottom',
      requires: CAN_EDIT,
    },
  ],
};

const record: TabTourTopic = {
  id: 'customers.record',
  title: "A customer's page",
  summary: 'Opening a customer: the top, the three tabs, and getting back.',
  requires: NEEDS_CUSTOMER,
  unavailableText: NEEDS_CUSTOMER_TEXT,
  steps: [
    {
      id: 'customers.record.open',
      label: 'Open one',
      title: 'One person, one page',
      body: 'Click any customer to open their page. Everything about them is there.',
      route: '/customers',
      anchors: [ROW],
      side: 'bottom',
      requires: { record: 'customerId' },
    },
    {
      id: 'customers.record.top',
      label: 'The top',
      title: 'Their name, and what is wrong',
      body: 'Beside the name is their ID check. If they are blocked, owe you money or their license has run out, a coloured line says so right under it. No line means nothing is wrong.',
      ...at('details'),
      anchors: ['[data-tour="customer-problems"]', HEAD],
      side: 'bottom',
    },
    {
      id: 'customers.record.sections',
      label: 'Three tabs',
      title: 'Details, Rentals, Money',
      body: 'Details is who they are, Rentals is what they booked, and Money is what they owe and paid.',
      ...at('details'),
      anchors: ['[data-tour="customer-tabs"]', HEAD],
      side: 'bottom',
    },
    {
      id: 'customers.record.back',
      label: 'Back',
      title: 'Back to the list',
      body: 'This arrow takes you back to all your customers.',
      ...at('details'),
      anchors: ['[data-tour="customer-back"]', HEAD],
      side: 'bottom',
    },
    {
      id: 'customers.more.messages',
      label: 'Messages',
      title: 'Talking to them',
      body: 'Messages to a customer are not kept on their page. They live here: texts, emails and calls in one place.',
      route: '/customers',
      anchors: ['[aria-label^="Multi Chat"]'],
      side: 'bottom',
      requires: { record: 'customerId' },
    },
  ],
};

const details: TabTourTopic = {
  id: 'customers.details',
  title: 'Their details and ID check',
  summary: 'Contact, license, files, the smaller details, and checking their ID.',
  requires: NEEDS_CUSTOMER,
  unavailableText: NEEDS_CUSTOMER_TEXT,
  steps: [
    {
      id: 'customers.details.contact',
      label: 'Contact',
      title: 'Who they are',
      body: 'Their email, phone, date of birth and address. Press Edit to change them, then Save.',
      ...at('details'),
      anchors: ['[data-tour="customer-contact"]', openTab('details')],
      side: 'bottom',
    },
    {
      id: 'customers.details.licence',
      label: 'License',
      title: 'Their driver’s license',
      body: 'The number, the state and when it runs out. The line under it says whether your team typed it or the ID check read it.',
      ...at('details'),
      anchors: ['[data-tour="customer-license"]', openTab('details')],
      side: 'bottom',
    },
    {
      id: 'customers.verification.status',
      label: 'ID check',
      title: 'Check their ID',
      body: 'This is the button for their ID check. Not verified starts one: email or text them the link, or show a code to scan. Once they have done it, press it to see the result and their photos.',
      ...at('details'),
      anchors: ['[data-tour="customer-status"]', HEAD],
      side: 'bottom',
      notes: [{ text: 'Nobody can type a result in, which is what makes it evidence.' }],
    },
    {
      id: 'customers.more.documents',
      label: 'Files',
      title: 'Files you keep on them',
      body: 'Press Files to open it. Add a file, download one, or mark it verified. Each file is scanned, and one that needs a look says why.',
      ...at('details'),
      anchors: ['[data-tour="customer-files"] > button', openTab('details')],
      side: 'top',
    },
    {
      id: 'customers.details.more',
      label: 'More details',
      title: 'The smaller things',
      body: 'Press More details for their emergency contact, a company account, gig driver proof, and whether they agreed to text messages.',
      ...at('details'),
      anchors: ['[data-tour="customer-more"] > button', openTab('details')],
      side: 'top',
    },
    {
      id: 'customers.verification.list',
      label: 'On the list',
      title: 'What each word means',
      body: 'The list says it for every customer. Link sent and In progress are waiting on them, Verified passed and Failed did not. Needs a look is for you to decide, and Expired means the link ran out after 24 hours.',
      route: '/customers',
      anchors: ['[data-tour="customers-verified-column"]', ROW],
      side: 'bottom',
      requires: { record: 'customerId' },
    },
  ],
};

const rentals: TabTourTopic = {
  id: 'customers.rentals',
  title: 'Their rentals',
  summary: 'Every booking they have held, and what your staff thought of them.',
  requires: NEEDS_CUSTOMER,
  unavailableText: NEEDS_CUSTOMER_TEXT,
  steps: [
    {
      id: 'customers.rentals.list',
      label: 'Rentals',
      title: 'What they have booked',
      body: 'Every rental they book shows here with its vehicle, dates, status and total, newest first.',
      ...at('rentals'),
      anchors: ['[data-tour="customer-rentals"]', emptyIn('rentals'), openTab('rentals')],
      side: 'bottom',
    },
    {
      id: 'customers.rentals.row',
      label: 'A rental',
      title: 'Open one',
      body: 'Click a row to go straight to that rental. Anything still owed on it shows under the total.',
      ...at('rentals'),
      anchors: ['[data-tour="customer-rental-row"]'],
      side: 'bottom',
    },
    {
      id: 'customers.more.reviews',
      label: 'Staff rating',
      title: 'What your staff thought',
      body: 'Your staff rate the customer out of 10 after a rental. The customer never sees it.',
      ...at('rentals'),
      anchors: ['[data-tour="customer-reviews"]'],
      side: 'top',
    },
  ],
};

const money: TabTourTopic = {
  id: 'customers.money',
  title: 'What they owe and have paid',
  summary: 'What is owed, collecting a payment, every charge, the statement and fines.',
  requires: NEEDS_CUSTOMER,
  unavailableText: NEEDS_CUSTOMER_TEXT,
  steps: [
    {
      id: 'customers.money.totals',
      label: 'What they owe',
      title: 'One number first',
      body: 'What they owe you right now, with what was charged and received under it. I work it out from the list below, nobody types it in.',
      ...at('money'),
      anchors: ['[data-tour="customer-money-net"]', emptyIn('money'), openTab('money')],
      side: 'bottom',
    },
    {
      id: 'customers.money.collect',
      label: 'Collect',
      title: 'Collect a payment',
      body: 'When they owe you, this records cash, card, bank transfer and more, charges a card, or emails them a link to pay.',
      ...at('money'),
      // Only there when something is owed; without it the step is left out.
      anchors: ['[data-tour="customer-money-collect"]'],
      side: 'bottom',
      requires: { record: 'customerId', tab: 'customers', edit: true },
    },
    {
      id: 'customers.money.ledger',
      label: 'Charges and payments',
      title: 'Every charge and payment',
      body: 'Newest first, with the balance after every row, so you can see where each number came from.',
      ...at('money'),
      anchors: ['[data-tour="customer-money-ledger"]', openTab('money')],
      side: 'top',
    },
    {
      id: 'customers.money.statement',
      label: 'Statement',
      title: 'A statement to send',
      body: 'Statement makes a printable page of their whole history with you, under your company name and logo.',
      ...at('money'),
      anchors: ['[data-tour="customer-money-statement"]'],
      side: 'bottom',
    },
    {
      id: 'customers.rentals.fines',
      label: 'Fines',
      title: 'Fines and tolls',
      body: 'Tickets and tolls that came in against a vehicle while they had it. Click one to open it.',
      ...at('money'),
      anchors: ['[data-tour="customer-fines"]', openTab('money')],
      side: 'top',
    },
  ],
};

const standing: TabTourTopic = {
  id: 'customers.standing',
  title: 'Blocking, status and deleting',
  summary: 'Blocking someone from the list, and the menu on their page.',
  requires: NEEDS_CUSTOMER,
  unavailableText: NEEDS_CUSTOMER_TEXT,
  steps: [
    {
      id: 'customers.standing.blocked',
      label: 'Block',
      title: 'Block someone from the list',
      body: 'Press Block, say why, and they drop out of this list. To see them again or unblock them, press Blocked above the list.',
      route: '/customers',
      anchors: ['[data-tour="customer-row-block"]', ROW],
      side: 'bottom',
      requires: { record: 'customerId' },
    },
    {
      id: 'customers.standing.menu',
      label: 'On their page',
      title: 'Everything else is in this menu',
      body: 'Send their sign-in details, see everything that happened, change their status, block them or delete them.',
      ...at('details'),
      anchors: ['[data-tour="customer-menu"]', HEAD],
      side: 'bottom',
      notes: [{ text: 'Someone with rentals cannot be deleted. Set them to Inactive instead, and the history stays.' }],
    },
  ],
};

export const CUSTOMERS_TAB_TOUR: TabTour = {
  id: 'customers',
  label: 'Customers',
  homeRoute: '/customers',
  emptyMessage:
    'There is not enough of this tab open to you to walk through. A head admin can widen your access to Customers.',
  topics: [list, add, arrive, record, details, rentals, money, standing],
};
