import { fetchCurrentOffer, type CurrentCampaign } from "@/lib/campaign";
import { lookupPromoOffer } from "@/lib/promo-lookup-server";
import type { PromoOffer } from "@/lib/promo-offer";

/**
 * The running campaign (NEWYEAR20 until 31 Dec, 11:59pm ET) and the offer its cards show, read on
 * the server per request, so the offer goes by itself when the campaign ends.
 *
 * One implementation for every page that shows the plan cards: the landing page and the Turo
 * alternative page. `testNow` fakes the clock on staging and locally (`?offer_now=`), never on
 * drive-247.com (see isProductionHost / parseOfferNow in lib/campaign.ts).
 *
 * The offer carries the campaign's words, because the cards' small print ("New accounts only. Ends
 * 31 Dec, 11:59pm ET.") needs the campaign's end.
 */
export async function fetchCampaignOffer(
  testNow: string | null,
): Promise<{ campaign: CurrentCampaign | null; offer: PromoOffer | null }> {
  const current = await fetchCurrentOffer(testNow);
  const campaign = current.campaign;
  if (!campaign) return { campaign: null, offer: null };
  const campaignOffer = campaign.offer ?? (await lookupPromoOffer(campaign.code));
  return {
    campaign,
    offer: campaignOffer && {
      ...campaignOffer,
      campaign: {
        name: campaign.name,
        headline: campaign.headline,
        finePrint: campaign.finePrint,
        bannerText: campaign.bannerText,
        endsAt: campaign.endsAt,
      },
    },
  };
}
