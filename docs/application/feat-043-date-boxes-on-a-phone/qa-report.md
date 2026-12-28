# QA report · feat-043 · Date boxes on a phone

**Checked by:** Hamza (Claude helped test) · **Status:** 0 of 4 checked

An iPhone shows an empty date box as a blank box. Now it says "Select date" and has a calendar on the right, on every date box in the portal and the booking site. Computers are unchanged: they already show mm/dd/yyyy. The super admin is not done.

## Part 1 · Full check

Where: https://northwind.portal.ray2.drive-247.com, on a phone.

### 1. The car page

- **Do:** Vehicles → a car → Extras, weekend and holiday prices → Individual days. Pick a date.
- **You should see:** The empty box says "Select date". After picking, it shows the date and the words are gone.
- [ ] Checked

### 2. The customer page

- **Do:** Customers → a customer with no date of birth → Edit. Then Cancel.
- **You should see:** Date of birth says "Select date", with the calendar on the right, inside the form's edge.
- [ ] Checked

### 3. Clearing a date

- **Do:** Pick a date in any empty box, then open it again and press Reset.
- **You should see:** The box says "Select date" again.
- [ ] Checked

### 4. The booking site

- **Do:** Open https://northwind.ray2.drive-247.com/apply. (The booking form itself asks for no date of birth.)
- **You should see:** Date of birth says "Select date" while it is empty, and can still be filled in.
- [ ] Checked
