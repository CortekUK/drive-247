// Default Agreement Template (HTML format for TipTap editor)
// Full rental agreement with vehicle details, customer info, and Terms & Conditions

export const DEFAULT_AGREEMENT_TEMPLATE = `<h1>RENTAL AGREEMENT</h1>
<p><strong>Agreement Date:</strong> {{agreement_date}}</p>
<p><strong>Rental Reference:</strong> {{rental_number}}</p>
<hr>

<h2>Vehicle Details</h2>
<table>
<tr><td><strong>Make</strong></td><td>{{vehicle_make}}</td></tr>
<tr><td><strong>Model</strong></td><td>{{vehicle_model}}</td></tr>
<tr><td><strong>Year</strong></td><td>{{vehicle_year}}</td></tr>
<tr><td><strong>Registration</strong></td><td>{{vehicle_reg}}</td></tr>
<tr><td><strong>Color</strong></td><td>{{vehicle_color}}</td></tr>
<tr><td><strong>Mileage Allowance</strong></td><td>{{mileage_allowance}}</td></tr>
<tr><td><strong>Excess Mileage Rate</strong></td><td>{{excess_mileage_rate}}</td></tr>
</table>

<h2>Customer Details</h2>
<table>
<tr><td><strong>Name</strong></td><td>{{customer_name}}</td></tr>
<tr><td><strong>Email</strong></td><td>{{customer_email}}</td></tr>
<tr><td><strong>Phone</strong></td><td>{{customer_phone}}</td></tr>
<tr><td><strong>License Number</strong></td><td>{{customer_license_number}}</td></tr>
<tr><td><strong>Gig Driver</strong></td><td>{{is_gig_driver}}</td></tr>
</table>

{{#if is_gig_driver}}
<h3>Gig Driver Acknowledgement</h3>
<p>The Renter has declared that this vehicle will be used for ride-hailing or delivery work (e.g., Uber, Lyft, DoorDash). The Renter confirms that they hold any additional permits or rideshare endorsements required by their platform of choice and by local law, and that their personal insurance (or rideshare insurance add-on) provides cover for commercial use where applicable.</p>
{{/if}}

<p><strong>Additional Authorised Drivers:</strong> {{additional_drivers_list}}</p>
<p>Each additional driver listed above is authorised to operate the rented vehicle under the same terms as the primary Renter. Each must complete the identity-verification step and sign this agreement before driving.</p>

<h2>Rental Period</h2>
<table>
<tr><td><strong>Start Date</strong></td><td>{{rental_start_date}}</td></tr>
<tr><td><strong>End Date</strong></td><td>{{rental_end_date}}</td></tr>
<tr><td><strong>Rental Price</strong></td><td>{{rental_price}} ({{rental_period_type}})</td></tr>
</table>

<h2>Vehicle Collection &amp; Return</h2>
<table>
<tr><td><strong>Scheduled Collection</strong></td><td>{{pickup_datetime}}</td></tr>
<tr><td><strong>Scheduled Return</strong></td><td>{{return_datetime}}</td></tr>
<tr><td><strong>Vehicle Collected</strong></td><td>{{vehicle_collected_at}}</td></tr>
<tr><td><strong>Vehicle Returned</strong></td><td>{{vehicle_returned_at}}</td></tr>
<tr><td><strong>Odometer at Collection</strong></td><td>{{collection_mileage}}</td></tr>
<tr><td><strong>Odometer at Return</strong></td><td>{{return_mileage}}</td></tr>
<tr><td><strong>Times Recorded In</strong></td><td>{{rental_timezone}}</td></tr>
</table>

<hr>

<h2>Terms & Conditions</h2>
<p>The Customer agrees to rent the vehicle described above for the specified rental period and confirms that all information provided is accurate and complete.</p>
<p>Payment is due in accordance with the agreed schedule. Late payments, failed authorizations, or chargebacks may result in additional charges or immediate termination of the rental.</p>
<p>The vehicle is provided in safe, operable condition. The Customer agrees to return the vehicle on time, in substantially the same condition as received, reasonable wear and tear excepted. The Customer is responsible for fuel level, cleanliness, and any excessive wear, damage, or loss occurring during the rental period.</p>
<p>The vehicle may be used for lawful purposes only and may not be subleased, sold, or operated by any driver not expressly authorized by the rental company. Prohibited use includes, but is not limited to, racing, towing (unless approved), off-road use, or operation while impaired.</p>
<p>The Customer assumes full responsibility for any loss, damage, theft, or liability arising during the rental period, including loss of use, diminution of value, towing, storage, administrative, and recovery fees, unless such amounts are expressly covered by an accepted protection product.</p>
<h3>Insurance & Liability</h3>
<p>The rental company does not provide primary automobile liability insurance unless explicitly stated in writing. The Customer confirms that they maintain valid automobile liability insurance or have elected to purchase optional protection products, if offered. Optional protection products are subject to separate terms, may be administered by third-party providers, and are not insurance unless expressly stated. Coverage exclusions may apply. The rental company makes no representation as to the adequacy of any insurance or protection selected.</p>
<p>The Customer is solely responsible for all traffic violations, parking tickets, tolls, congestion charges, and related administrative fees incurred during the rental period, including those processed after vehicle return.</p>
<p>The rental company reserves the right to terminate this agreement immediately in the event of misuse, non-payment, or breach of these terms. Early termination does not relieve the Customer of outstanding charges.</p>
<p>This agreement shall be governed by the laws of the State in which the rental company operates, without regard to conflict-of-law principles.</p>
{{terms_and_conditions}}

<p><strong>By signing below, the Customer acknowledges that they have read, understood, and agree to these Terms & Conditions.</strong></p>

<hr>

<h2>Signatures</h2>
<p><strong>Customer Signature:</strong> _______________________________</p>
<p><strong>Date:</strong> _______________________________</p>
<p>&nbsp;</p>
<p><strong>For {{company_name}}</strong></p>
<p><strong>Authorized Signature:</strong> _______________________________</p>
<p><strong>Date:</strong> _______________________________</p>
`;

// Extension-tailored default template — for agreements sent when the rental
// is being extended past its original end date. References the original rental
// and the extension period only; carries forward all terms of the original.
export const EXTENSION_AGREEMENT_TEMPLATE = `<h1>RENTAL EXTENSION AGREEMENT</h1>
<p><strong>Agreement Date:</strong> {{agreement_date}}</p>
<p><strong>Rental Reference:</strong> {{rental_number}}</p>
<p><strong>Extension Number:</strong> #{{extension_number}}</p>
<hr>

<h2>Original Rental</h2>
<table>
<tr><td><strong>Rental Reference</strong></td><td>{{rental_number}}</td></tr>
<tr><td><strong>Customer</strong></td><td>{{customer_name}}</td></tr>
<tr><td><strong>Vehicle</strong></td><td>{{vehicle_year}} {{vehicle_make}} {{vehicle_model}} ({{vehicle_reg}})</td></tr>
<tr><td><strong>Original Start Date</strong></td><td>{{rental_start_date}}</td></tr>
<tr><td><strong>Previous End Date</strong></td><td>{{extension_previous_end_date}}</td></tr>
</table>

<h2>Extension Period</h2>
<table>
<tr><td><strong>Extension #</strong></td><td>{{extension_number}}</td></tr>
<tr><td><strong>Extension Starts</strong></td><td>{{extension_previous_end_date}}</td></tr>
<tr><td><strong>New End Date</strong></td><td>{{extension_new_end_date}}</td></tr>
<tr><td><strong>Additional Days</strong></td><td>{{extension_days}}</td></tr>
<tr><td><strong>Rate ({{rental_period_type}})</strong></td><td>{{rental_price}}</td></tr>
<tr><td><strong>Mileage Allowance</strong></td><td>{{mileage_allowance}}</td></tr>
<tr><td><strong>Excess Mileage Rate</strong></td><td>{{excess_mileage_rate}}</td></tr>
</table>

<h2>Vehicle Collection &amp; Return</h2>
<table>
<tr><td><strong>Scheduled Collection</strong></td><td>{{pickup_datetime}}</td></tr>
<tr><td><strong>Scheduled Return</strong></td><td>{{return_datetime}}</td></tr>
<tr><td><strong>Vehicle Collected</strong></td><td>{{vehicle_collected_at}}</td></tr>
<tr><td><strong>Vehicle Returned</strong></td><td>{{vehicle_returned_at}}</td></tr>
<tr><td><strong>Odometer at Collection</strong></td><td>{{collection_mileage}}</td></tr>
<tr><td><strong>Odometer at Return</strong></td><td>{{return_mileage}}</td></tr>
<tr><td><strong>Times Recorded In</strong></td><td>{{rental_timezone}}</td></tr>
</table>

<hr>

<h2>Purpose of This Agreement</h2>
<p>This document is an extension to the existing Rental Agreement identified above (the "Original Agreement"). The Customer is requesting, and the Rental Company is granting, additional use of the same vehicle from the Previous End Date through the New End Date shown above. No other terms of the Original Agreement are renegotiated by this extension.</p>

<h2>Continuation of Original Terms</h2>
<p>All terms, conditions, obligations, and protections set out in the Original Agreement — including without limitation those covering use of vehicle, prohibited use, fuel and condition on return, traffic violations and tolls, damage and loss, insurance and liability, payment authorization, late payment, chargebacks, termination, and governing law — remain in full force during this extension period. The Customer reaffirms each of those terms by signing this extension.</p>

<h2>Charges for This Extension</h2>
<p>The Customer agrees to pay all charges associated with this extension period, including the rental rate, taxes, service fees, tolls, fines, and any damage or loss incurred during the extension. Charges accrue under the same billing cadence as the Original Agreement (upfront for fixed-term extensions).</p>
<ul>
<li><strong>Payment authorization.</strong> The Customer authorizes the Rental Company to charge the payment method on file for all amounts arising under this extension. Failed payments, expired cards, declines, or chargebacks may result in immediate termination and recovery of the vehicle.</li>
<li><strong>Pre-authorization.</strong> Where required, the Rental Company may place an additional pre-authorization hold on the Customer's payment method to cover the extension period. This hold is released or captured against actual charges in accordance with the card network's rules.</li>
<li><strong>No further extension implied.</strong> Granting this extension does not entitle the Customer to any further extension. Each subsequent extension requires a separate written agreement.</li>
</ul>

<h2>Vehicle Condition &amp; Return</h2>
<p>The Customer acknowledges that the vehicle remains in safe, operable condition as of the start of this extension and accepts the vehicle in its current state. The Customer agrees to return the vehicle by the New End Date, in substantially the same condition, fueled and clean to the same standard required under the Original Agreement, reasonable wear and tear excepted.</p>
<p>If the vehicle is not returned by the New End Date and no further extension has been agreed in writing, the Rental Company may treat the vehicle as overdue, terminate the rental, charge a late return fee in accordance with its policy, and pursue recovery of the vehicle and all amounts owed.</p>

<h2>Termination</h2>
<p>The Rental Company may terminate this extension and recover the vehicle at any time in the event of non-payment, payment-method failure, misuse, breach of these or the Original Agreement's terms, or any conduct that creates a risk to the vehicle or third parties. Termination of this extension does not relieve the Customer of any outstanding charges accrued through the date of termination, including under the Original Agreement.</p>

<p><strong>By signing below, the Customer acknowledges that they have read and understood this Extension Agreement, reaffirm all terms of the Original Rental Agreement, and authorize the Rental Company to charge the payment method on file for all amounts that accrue during the extension period.</strong></p>

<hr>

<h2>Signatures</h2>
<p><strong>Customer Signature:</strong> _______________________________</p>
<p><strong>Date:</strong> _______________________________</p>
<p>&nbsp;</p>
<p><strong>For {{company_name}}</strong></p>
<p><strong>Authorized Signature:</strong> _______________________________</p>
<p><strong>Date:</strong> _______________________________</p>
`;

export const DEFAULT_TEMPLATE_NAME = 'Default Template';

// Template type identifier
export type TemplateType = 'default' | 'custom';

// Template category — defined here (not in the hook) so getDefaultTemplateForCategory
// can reference it without creating a circular import.
export type TemplateCategory = 'standard' | 'extension';

// Per-category default template lookup. Each category routes to its purpose-built
// template; standard / unknown categories fall back to DEFAULT_AGREEMENT_TEMPLATE.
export function getDefaultTemplateForCategory(category: TemplateCategory): string {
  switch (category) {
    case 'extension':
      return EXTENSION_AGREEMENT_TEMPLATE;
    default:
      return DEFAULT_AGREEMENT_TEMPLATE;
  }
}
