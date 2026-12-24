/**
 * The Customers tab tour: ten topics, in the order an operator meets them.
 *
 *   1 list          the list page: graph, card, search, filters, rows, columns, export
 *   2 add           the Add Customer form, opened by the tour itself
 *   3 arrive        other ways in: the booking site, the invite link, CSV import
 *   4 record        opening a customer: sections, saving, At a glance, back
 *   5 details       identity, address, account holder, next of kin, licence, gig proof
 *   6 verification  the licence and face check, its statuses, running it again
 *   7 rentals       their bookings, the cars they had, fines
 *   8 money         totals, collecting a payment, ledger, statement, payment links
 *   9 standing      status, blocking with you, the blocklist, deleting
 *  10 more          documents, consent, reviews, activity, messages
 *
 * Topics 4 to 10 open a real customer: the first one the list has drawn (see
 * `readSampleIds`). With no customer yet they show as locked in the menu.
 *
 * Record anchors are section titles in `components/customers-v2/customer-detail`.
 * `Panel` marks its title `cpanel-<title>` and `Section` marks its heading
 * `csec-<title>` (`kit.tsx`), so renaming a heading means updating it here too.
 * Each one exists only on its own section, so a step never lands on the
 * section the tour is leaving.
 */

import type { TourStep } from '@/lib/first-rental-tour';
import { recordRoute, type TabTour, type TabTourTopic } from './index';

/** The list page's own heading: the last resort under every list step. */
const LIST_HEADING = ['[data-slot="sidebar-inset"] h1', 'main h1'] as const;
const CHART = '[data-tour="customers-chart"]';
const ROW = '[data-tour="customer-row"]';
/** A record section's title, by its marker. */
const panel = (title: string) => `[data-tour="cpanel-${title}"]`;
/** A heading inside a record section, by its marker. */
const sec = (title: string) => `[data-tour="csec-${title}"]`;
/** The box a section draws when it holds nothing yet: "No rentals yet". */
const empty = (title: string) => `[data-tour="cpanel-${title}"] + div [data-tour="customer-empty"]`;
const at = (section: string): Pick<TourStep, 'route' | 'routeFor' | 'requires'> => ({
  route: '/customers',
  routeFor: (ctx) => recordRoute(ctx.sampleIds?.customerId, '/customers', `section=${section}`),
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
      body: 'Newest customers come first. Click anywhere on a row to open their record.',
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
      notes: [{ text: 'Verification has its own topic, with what each word means.' }],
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
  title: "A customer's record",
  summary: 'Opening a customer: its sections, how it saves, and At a glance.',
  requires: NEEDS_CUSTOMER,
  unavailableText: NEEDS_CUSTOMER_TEXT,
  steps: [
    {
      id: 'customers.record.open',
      label: 'Open one',
      title: 'One person, one page',
      body: 'Click any customer to open their record. Everything about them is there, split into sections.',
      route: '/customers',
      anchors: [ROW],
      side: 'bottom',
      requires: { record: 'customerId' },
    },
    {
      id: 'customers.record.sections',
      label: 'Sections',
      title: 'Eleven sections, three groups',
      body: 'Inside a record the menu becomes its sections: the person, their standing with you, and their history.',
      ...at('identity'),
      anchors: ['[data-sidebar="sidebar"] [data-sidebar="content"]', '[data-sidebar="sidebar"]'],
      mobileAnchors: ['[data-record-dock]'],
      mobileBody: 'A record has eleven sections. The middle button of this bar lists them all and shows which one you are on.',
      side: 'right',
    },
    {
      id: 'customers.record.saves',
      label: 'Saving',
      title: 'There is no Save button',
      body: 'What you type is saved as you go. Each section says what it is for right under its name.',
      ...at('identity'),
      anchors: [panel('identity')],
      side: 'bottom',
      notes: [{ text: 'If they are blocked, rejected or their license has run out, a red line says so at the top of every section.' }],
    },
    {
      id: 'customers.record.glance',
      label: 'At a glance',
      title: 'Can they have the keys?',
      body: 'At a glance adds everything up and says Ready to rent, Not ready or Cannot rent, and what is in the way. Each line takes you to the section that owns it.',
      ...at('identity'),
      // A wide screen shows it as a column; narrower ones put it on the bar at the bottom.
      anchors: ['aside[aria-label="At a glance"]', '[data-record-dock] button[aria-label="At a glance"]'],
      side: 'left',
    },
    {
      id: 'customers.record.back',
      label: 'Back',
      title: 'Back to the list',
      body: 'All customers takes you back to the list. The address keeps the section you are on, so a saved link opens it right here.',
      ...at('identity'),
      anchors: ['[data-sidebar="sidebar"] a[href="/customers"]', '[data-record-dock] a[aria-label="All customers"]'],
      mobileAnchors: ['[data-record-dock] a[aria-label="All customers"]'],
      mobileBody: 'The arrow on the left of this bar takes you back to all your customers. The address keeps the section you are on, so a saved link opens it right here.',
      side: 'right',
    },
  ],
};

const details: TabTourTopic = {
  id: 'customers.details',
  title: 'Their details and license',
  summary: 'Contact, address, account holder, emergency contact, license and gig proof.',
  requires: NEEDS_CUSTOMER,
  unavailableText: NEEDS_CUSTOMER_TEXT,
  steps: [
    {
      id: 'customers.details.contact',
      label: 'Contact',
      title: 'Who they are',
      body: 'Name, email, phone, date of birth and timezone. Their timezone decides when their reminders and lockbox codes are sent.',
      ...at('identity'),
      anchors: [sec('contact'), panel('identity')],
      side: 'bottom',
    },
    {
      id: 'customers.details.address',
      label: 'Address',
      title: 'Where they live',
      body: 'When their ID is checked, the address read off their license is compared with this one.',
      ...at('identity'),
      anchors: [sec('address'), panel('identity')],
      side: 'top',
    },
    {
      id: 'customers.details.holder',
      label: 'Account holder',
      title: 'A person or a company',
      body: 'A company account bills and signs under the business, not the driver. Pick Company to add the business name and registration.',
      ...at('identity'),
      anchors: [sec('account-holder'), panel('identity')],
      side: 'top',
    },
    {
      id: 'customers.details.kin',
      label: 'Next of kin',
      title: 'Who to call',
      body: 'The person to call if something happens to the driver while the vehicle is out.',
      ...at('identity'),
      anchors: [sec('next-of-kin'), panel('identity')],
      side: 'top',
    },
    {
      id: 'customers.details.licence',
      label: 'License',
      title: 'Their driver’s license',
      body: 'The license number, issuing state and one more ID. The issue and expiry dates are read off the document by the ID check, not typed in.',
      ...at('licence'),
      // "Driver’s license", with "· Verified" or "· Typed, not verified" after it.
      anchors: ['[data-tour^="csec-driver-s-license"]', panel('license-driving')],
      side: 'bottom',
      notes: [{ text: 'An expired license shows in red on every section, because a vehicle cannot go out against it.' }],
    },
    {
      id: 'customers.details.gig',
      label: 'Gig driver',
      title: 'Gig drivers and their proof',
      body: 'Switch this on for Uber, Lyft or DoorDash drivers and keep their proof here. Proof they send from their own portal shows up too.',
      ...at('licence'),
      anchors: [sec('gig-driver'), panel('license-driving')],
      side: 'top',
    },
  ],
};

/** The driver check's own box on the record. */
const CHECK_BOX = '[data-tour="customer-verification-v2"]';

const verification: TabTourTopic = {
  id: 'customers.verification',
  title: 'License and face check',
  summary: 'How a customer is verified, what each status means, and running it again.',
  requires: NEEDS_CUSTOMER,
  unavailableText: NEEDS_CUSTOMER_TEXT,
  steps: [
    {
      id: 'customers.verification.verdict',
      label: 'The check',
      title: 'Are they who they say?',
      body: 'They photograph their license and take a selfie on their own phone. When they finish, each check shows in this box as passed or failed, with their photos.',
      ...at('verification'),
      anchors: [CHECK_BOX, panel('verification')],
      side: 'bottom',
      notes: [{ text: 'Nobody can type a result in, which is what makes it evidence.' }],
    },
    {
      id: 'customers.verification.status',
      label: 'What it says',
      title: 'What each word means',
      body: 'Not verified means no check yet. Link sent and In progress are waiting on them, Verified passed and Failed did not. Needs a look is for you to decide, and Expired means the link ran out after 24 hours.',
      ...at('verification'),
      anchors: [`${CHECK_BOX} [data-tour="verification-status"]`, panel('verification')],
      side: 'bottom',
    },
    {
      id: 'customers.verification.send',
      label: 'Start a check',
      title: 'Start a check',
      body: 'Verify starts one: pick what to check, then email or text the link, show a code to scan, or copy it. While you wait on them the button says Remind, and it goes once they pass.',
      ...at('verification'),
      anchors: [`${CHECK_BOX} [data-tour="verification-action"]`, panel('verification')],
      side: 'bottom',
      requires: { record: 'customerId', tab: 'customers', edit: true },
    },
    {
      id: 'customers.verification.against',
      label: 'Their details',
      title: 'The details behind it',
      body: 'The check is about the person typed under Identity and License & driving. Press either one to open it.',
      ...at('verification'),
      anchors: ['[data-tour="customer-verification-against"]', panel('verification')],
      side: 'bottom',
    },
    {
      id: 'customers.verification.list',
      label: 'On the list',
      title: 'The same words on the list',
      body: 'This column says it for every customer. Press the status to check someone or send a reminder.',
      route: '/customers',
      anchors: ['[data-tour="customers-verified-column"]', ROW],
      side: 'bottom',
      requires: { record: 'customerId' },
    },
  ],
};

const rentals: TabTourTopic = {
  id: 'customers.rentals',
  title: 'Their rentals and fines',
  summary: 'Every booking they have held, the vehicles they had, and fines.',
  requires: NEEDS_CUSTOMER,
  unavailableText: NEEDS_CUSTOMER_TEXT,
  steps: [
    {
      id: 'customers.rentals.stats',
      label: 'Rentals',
      title: 'What they have booked',
      body: 'How many bookings they have held, what they were worth and how long they usually keep a vehicle. Cancelled ones are left out of the value.',
      ...at('rentals'),
      anchors: ['[data-tour="customer-rentals"]', empty('rentals'), panel('rentals')],
      whenEmpty: {
        title: 'Their rentals show here',
        body: 'Once they book, you see how many rentals they have had, what they were worth, and each one with its dates, total and what is owed.',
      },
      side: 'bottom',
    },
    {
      id: 'customers.rentals.list',
      label: 'By booking or vehicle',
      title: 'Each booking, or each vehicle',
      body: 'By booking lists every rental. By car groups them by the vehicle they drove, which helps before you hand the same vehicle over again.',
      ...at('rentals'),
      anchors: ['[data-tour="customer-rentals-view"]', empty('rentals'), panel('rentals')],
      side: 'bottom',
    },
    {
      id: 'customers.rentals.row',
      label: 'A rental',
      title: 'One booking',
      body: 'The vehicle, the dates, the total, what is still owed and its status. Open takes you straight to the rental.',
      ...at('rentals'),
      anchors: ['[data-tour="customer-rental-row"]', empty('rentals'), panel('rentals')],
      side: 'top',
    },
    {
      id: 'customers.rentals.fines',
      label: 'Fines',
      title: 'Fines and tolls',
      body: 'Citations and tolls that came in against a vehicle while they had it, with what is unpaid and what is settled.',
      ...at('fines'),
      anchors: ['[data-tour="customer-fines"]', empty('fines'), panel('fines')],
      side: 'bottom',
    },
  ],
};

const money: TabTourTopic = {
  id: 'customers.money',
  title: 'What they owe and have paid',
  summary: 'Totals, collecting a payment, the ledger and their statement.',
  requires: NEEDS_CUSTOMER,
  unavailableText: NEEDS_CUSTOMER_TEXT,
  steps: [
    {
      id: 'customers.money.totals',
      label: 'Totals',
      title: 'Four numbers',
      body: 'Charged, Received, Outstanding and Credit on account. I work them out from the ledger below, nobody types them in.',
      ...at('money'),
      anchors: ['[data-tour="customer-money-totals"]', empty('money'), panel('money')],
      whenEmpty: {
        title: 'Their money shows here',
        body: 'After the first charge you see what was charged, received and still owed, with a button to collect a payment and a statement to send.',
      },
      side: 'bottom',
    },
    {
      id: 'customers.money.collect',
      label: 'Collect',
      title: 'Collect a payment',
      body: 'When they owe you, this records cash, card, bank transfer and more, charges a card, or emails them a link to pay. The money lands as credit on their account.',
      ...at('money'),
      anchors: ['[data-tour="customer-money-collect"]', '[data-tour="customer-money-net"]', empty('money'), panel('money')],
      side: 'right',
      requires: { record: 'customerId', tab: 'customers', edit: true },
    },
    {
      id: 'customers.money.billing',
      label: 'Billing',
      title: 'How they pay',
      body: 'How they have paid before, and whether there is a saved card on file that can be charged without asking.',
      ...at('money'),
      anchors: ['[data-tour="customer-money-billing"]', empty('money'), panel('money')],
      side: 'left',
    },
    {
      id: 'customers.money.ledger',
      label: 'Ledger',
      title: 'Every charge and payment',
      body: 'Oldest first, with the balance after every row, so you can see where each number came from.',
      ...at('money'),
      anchors: [sec('ledger'), empty('money'), panel('money')],
      side: 'top',
    },
    {
      id: 'customers.money.statement',
      label: 'Statement',
      title: 'A statement to send',
      body: 'Statement of account makes a printable statement of their whole history with you, under your company name and logo.',
      ...at('money'),
      anchors: ['[data-tour="customer-money-statement"]', sec('ledger'), empty('money'), panel('money')],
      side: 'top',
    },
    {
      id: 'customers.money.requests',
      label: 'Payment requests',
      title: 'Links you sent them',
      body: 'Payment links sent to this customer, each marked when it is paid. Open one to see what they see.',
      ...at('money'),
      anchors: [sec('payment-requests'), empty('money'), panel('money')],
      side: 'top',
    },
  ],
};

const standing: TabTourTopic = {
  id: 'customers.standing',
  title: 'Status and blocking',
  summary: 'Active, Inactive or Rejected, the two kinds of block, and deleting.',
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
      id: 'customers.standing.status',
      label: 'Status',
      title: 'Active, Inactive or Rejected',
      body: 'Active can book and rent. Inactive keeps their history but stops the account being used, and Rejected is a decision with a reason written down.',
      ...at('account'),
      anchors: [sec('status'), panel('account')],
      side: 'bottom',
    },
    {
      id: 'customers.standing.block',
      label: 'On their page',
      title: 'Block them with you',
      body: 'This refuses new bookings on your account. Rentals already out carry on, and you can lift it any time.',
      ...at('account'),
      anchors: ['[data-tour="customer-block"]', panel('account')],
      side: 'top',
    },
    {
      id: 'customers.standing.blocklist',
      label: 'Blocklist',
      title: 'The blocklist',
      body: 'An entry is kept against their license, other ID or email, so it still catches them under a new account. Keep it for fraud, a stolen vehicle and the like.',
      ...at('account'),
      anchors: [sec('blocklist'), panel('account')],
      side: 'top',
    },
    {
      id: 'customers.standing.delete',
      label: 'Delete',
      title: 'Deleting a customer',
      body: 'This removes them for good. Someone with rentals cannot be deleted, so set them to Inactive instead and keep the history.',
      ...at('account'),
      anchors: ['[data-tour="customer-delete"]'],
      side: 'top',
      requires: { record: 'customerId', tab: 'customers', edit: true },
    },
  ],
};

const more: TabTourTopic = {
  id: 'customers.more',
  title: 'The rest of the record',
  summary: 'Documents, consent, staff reviews, activity, and messaging them.',
  requires: NEEDS_CUSTOMER,
  unavailableText: NEEDS_CUSTOMER_TEXT,
  steps: [
    {
      id: 'customers.more.documents',
      label: 'Documents',
      title: 'Files you keep on them',
      body: 'Files you upload about them, each with its type and the dates it is valid for. Each one is scanned, and I count what is expiring and what the scanner flagged.',
      ...at('documents'),
      anchors: [sec('files'), panel('documents')],
      side: 'bottom',
    },
    {
      id: 'customers.more.consent',
      label: 'Consent',
      title: 'May I text them?',
      body: 'Whether they agreed to text messages, and the date they did. WhatsApp is a separate permission.',
      ...at('consent'),
      anchors: [sec('text-messages'), panel('consent')],
      side: 'bottom',
    },
    {
      id: 'customers.more.reviews',
      label: 'Reviews',
      title: 'What your staff thought',
      body: 'Your staff rate the customer out of 10 after a rental. They never see it, and it is never on your booking site.',
      ...at('reviews'),
      anchors: ['[data-tour="customer-reviews"]', empty('reviews'), panel('reviews')],
      side: 'bottom',
    },
    {
      id: 'customers.more.activity',
      label: 'Activity',
      title: 'Everything that happened',
      body: 'Everything that has happened on this record, oldest first.',
      ...at('activity'),
      anchors: [panel('activity')],
      side: 'bottom',
    },
    {
      id: 'customers.more.messages',
      label: 'Messages',
      title: 'Talking to them',
      body: 'Messages to a customer are not kept on the record. They live here: texts, emails and calls in one place.',
      route: '/customers',
      anchors: ['[aria-label^="Multi Chat"]'],
      side: 'bottom',
      requires: { record: 'customerId' },
    },
  ],
};

export const CUSTOMERS_TAB_TOUR: TabTour = {
  id: 'customers',
  label: 'Customers',
  homeRoute: '/customers',
  emptyMessage:
    'There is not enough of this tab open to you to walk through. A head admin can widen your access to Customers.',
  topics: [list, add, arrive, record, details, verification, rentals, money, standing, more],
};
