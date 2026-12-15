-- feat-026: the help articles and the setup list stop describing our own
-- installments. Run it WITH the release, not before: until then the old screens
-- are still there. The rows exist only in production, so on staging this changes
-- nothing.
--
-- The assistant answers from a copy of the articles (`rag_documents`). After
-- this, run the `rag-init` edge function for each company that has a copy:
--   select distinct tenant_id from rag_documents where source_table = 'knowledge_articles';

-- The setup step that opens a settings tab that is gone. Hidden, not deleted.
do $$
begin
  if to_regclass('public.setup_checklist_items') is not null then
    update public.setup_checklist_items set is_published = false where item_key = 'installments';
  end if;
end $$;

update public.knowledge_articles
set title = 'How customers can pay in installments with Klarna',
    tags = array['klarna', 'installments', 'payments', 'stripe', 'split payment'],
    content = $article$Klarna lets a customer split the cost of a rental. You get the full amount up front from Stripe, and the customer pays Klarna back in parts. There is no payment plan to run in the portal.

Klarna is new and is not open to every company yet. If you do not see **Installments with Klarna** on the **Integrations** page, your company cannot use it yet.

**How to turn it on:**
1. Connect Stripe first. Klarna does not work with Square
2. Click **Integrations** in the sidebar
3. Open **Installments with Klarna** and press **Turn on**

**What it costs:** Stripe charges 5.99% + $0.30 for each Klarna payment, instead of your normal card fee. Klarna does not allow you to charge the customer extra for using it.

**What the customer sees:**
- Klarna appears next to Card when they pay the whole bill
- They choose a plan on Klarna's own page and come back when it is done
- Klarna decides which customers are approved. If Klarna says no, nothing is paid and they can use a card

**After a Klarna payment:**
- The rental shows **Paid in full with Klarna**
- Klarna gives us no card, so the customer is asked to add one. You need a card for the deposit hold and for later charges such as extensions, fines and damage
- You can refund a Klarna payment like any other payment, for up to 180 days

**When Klarna is not offered:** part payments, extensions, pay as you go and auto-extending rentals are paid by card.$article$
where id = 'ef8790e3-aace-462c-84a5-afaedc2fbe0d' and tenant_id is null;

-- One line out of each of the other four.
update public.knowledge_articles
set content = replace(content, E'\n   - **Installment Payments** configuration', '')
where id = '54c363df-58d5-4f44-abb9-13f47184948f' and tenant_id is null;

update public.knowledge_articles
set content = replace(content, E'\n   - **Installment Payments** — weekly/monthly configuration', '')
where id = '86933506-6113-453e-bfee-ad27d3b35955' and tenant_id is null;

update public.knowledge_articles
set content = replace(content, E'\n   **Payment:** Choose Full payment or Weekly/Monthly installment plan.\n   ', '')
where id = '0a03a25b-8774-41fc-a7ad-cc4740be43d6' and tenant_id is null;

update public.knowledge_articles
set content = replace(content, E'\n- Installment payment collection', '')
where id = 'ca0f1497-ed71-425c-a219-2d2934f4ef09' and tenant_id is null;
