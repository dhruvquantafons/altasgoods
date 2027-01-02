import type { Address, Customer } from "../types";
import { addDays, between, MOCK_EPOCH, pick, seeded } from "../utils";

/* ------------------------------ Customers ----------------------------- */

const first = ["Ananya", "Rahul", "Ishita", "Vivek", "Sneha", "Arjun", "Pooja", "Karan", "Divya", "Siddharth", "Meera", "Aman", "Nisha", "Rohit", "Tanvi", "Farhan", "Kavitha", "Manish", "Aisha", "Varun", "Simran", "Deepak", "Lavanya", "Nikhil", "Zoya", "Abhishek", "Shreya", "Gaurav", "Priyanka", "Yash"];
const last = ["Sharma", "Verma", "Iyer", "Nair", "Reddy", "Kapoor", "Gupta", "Das", "Menon", "Joshi", "Bose", "Malhotra", "Pillai", "Chopra", "Rao", "Khan", "Saxena", "Mishra", "Agarwal", "Singh"];
const places: [string, string, string][] = [
  ["Bengaluru", "Karnataka", "560034"], ["Mumbai", "Maharashtra", "400050"], ["New Delhi", "Delhi", "110017"],
  ["Hyderabad", "Telangana", "500033"], ["Chennai", "Tamil Nadu", "600020"], ["Pune", "Maharashtra", "411038"],
  ["Kolkata", "West Bengal", "700019"], ["Ahmedabad", "Gujarat", "380009"], ["Jaipur", "Rajasthan", "302017"],
  ["Lucknow", "Uttar Pradesh", "226010"], ["Kochi", "Kerala", "682020"], ["Chandigarh", "Chandigarh", "160017"],
  ["Indore", "Madhya Pradesh", "452010"], ["Gurugram", "Haryana", "122018"], ["Bhubaneswar", "Odisha", "751007"],
];

export const customers: Customer[] = Array.from({ length: 60 }, (_, i) => {
  const rand = seeded(9000 + i);
  const name = i === 0 ? "Ananya Sharma" : `${first[i % first.length]} ${last[(i * 7) % last.length]}`;
  const [city, state] = i === 0 ? places[0]! : pick(rand, places);
  const orders = i === 0 ? 34 : between(rand, 1, 48);
  const risk = i % 17 === 5 ? between(rand, 70, 95) : between(rand, 2, 40);
  return {
    id: `c-${String(i + 1).padStart(3, "0")}`,
    name,
    email: `${name.toLowerCase().replace(/\s+/g, ".")}@${pick(rand, ["gmail.com", "outlook.com", "yahoo.in", "proton.me"])}`,
    phone: `+91 ${pick(rand, ["98", "99", "97", "88", "70", "63"])}${between(rand, 10000000, 99999999)}`,
    city,
    state,
    joinedAt: addDays(MOCK_EPOCH, -between(rand, 10, 1900)).toISOString(),
    orders,
    lifetimeValue: orders * between(rand, 900, 6400),
    status: risk > 80 ? "flagged" : i % 29 === 13 ? "blocked" : "active",
    riskScore: risk,
    // the demo shopper: a long-time member whose phone matches her saved addresses
    ...(i === 0 ? { phone: "+91 98450 12345", joinedAt: "2021-03-14T09:12:00+05:30" } : {}),
  };
});

/** The signed-in shopper used across the storefront and account demo. */
export const CURRENT_CUSTOMER = customers[0]!;

export const customerAddresses: Address[] = [
  { id: "addr-1", name: "Ananya Sharma", phone: "+91 98450 12345", line1: "Flat 1204, Tower B, Lakeview Residency", line2: "Varthur Main Road, Whitefield", landmark: "Near Gunjur Lake", city: "Bengaluru", state: "Karnataka", pincode: "560087", type: "home", isDefault: true },
  { id: "addr-2", name: "Ananya Sharma", phone: "+91 98450 12345", line1: "4th Floor, Orion Tech Park", line2: "Outer Ring Road, Kadubeesanahalli", city: "Bengaluru", state: "Karnataka", pincode: "560103", type: "work" },
  { id: "addr-3", name: "Sunita Sharma", phone: "+91 99100 54321", line1: "B-42, Greater Kailash Part 1", city: "New Delhi", state: "Delhi", pincode: "110048", type: "other" },
];
