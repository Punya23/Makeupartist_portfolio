import assert from 'node:assert/strict';
import { enquiryText } from './enquiry.js';

assert.equal(
  enquiryText({ name: ' Asha ', occasion: 'Bridal makeup', date: '2027-02-05', note: ' Venue: Pune & 6 people ' }),
  "Hi Dhruvi, I'm Asha.\nI'd like to ask about: Bridal makeup\nDate: 5 February 2027\nVenue: Pune & 6 people",
);
// Date and note are optional: no empty lines, no "Invalid Date"
assert.equal(
  enquiryText({ name: 'Asha', occasion: 'Hair styling', date: '', note: '' }),
  "Hi Dhruvi, I'm Asha.\nI'd like to ask about: Hair styling",
);
console.log('enquiry: ok');
