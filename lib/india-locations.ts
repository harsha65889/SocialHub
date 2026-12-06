/**
 * lib/india-locations.ts — Indian states (Google Trends geo codes) and their major cities. Client-safe.
 * Google Trends has trending searches per country and per state; for a city, local news headlines are used.
 */
export type IndiaState = { code: string; name: string; cities: string[] }

export const INDIA_STATES: IndiaState[] = [
  { code: "IN-AP", name: "Andhra Pradesh", cities: ["Visakhapatnam", "Vijayawada", "Guntur", "Tirupati", "Nellore", "Kurnool", "Kakinada", "Rajahmundry"] },
  { code: "IN-AS", name: "Assam", cities: ["Guwahati", "Silchar", "Dibrugarh", "Jorhat"] },
  { code: "IN-BR", name: "Bihar", cities: ["Patna", "Gaya", "Bhagalpur", "Muzaffarpur"] },
  { code: "IN-CH", name: "Chandigarh", cities: ["Chandigarh"] },
  { code: "IN-CT", name: "Chhattisgarh", cities: ["Raipur", "Bhilai", "Bilaspur"] },
  { code: "IN-DL", name: "Delhi", cities: ["New Delhi", "Dwarka", "Rohini", "Noida", "Gurugram"] },
  { code: "IN-GA", name: "Goa", cities: ["Panaji", "Margao", "Vasco da Gama"] },
  { code: "IN-GJ", name: "Gujarat", cities: ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Gandhinagar"] },
  { code: "IN-HR", name: "Haryana", cities: ["Gurugram", "Faridabad", "Panipat", "Ambala"] },
  { code: "IN-HP", name: "Himachal Pradesh", cities: ["Shimla", "Manali", "Dharamshala"] },
  { code: "IN-JK", name: "Jammu & Kashmir", cities: ["Srinagar", "Jammu"] },
  { code: "IN-JH", name: "Jharkhand", cities: ["Ranchi", "Jamshedpur", "Dhanbad"] },
  { code: "IN-KA", name: "Karnataka", cities: ["Bengaluru", "Mysuru", "Mangaluru", "Hubballi", "Belagavi"] },
  { code: "IN-KL", name: "Kerala", cities: ["Thiruvananthapuram", "Kochi", "Kozhikode", "Thrissur"] },
  { code: "IN-MP", name: "Madhya Pradesh", cities: ["Bhopal", "Indore", "Gwalior", "Jabalpur"] },
  { code: "IN-MH", name: "Maharashtra", cities: ["Mumbai", "Pune", "Nagpur", "Nashik", "Aurangabad", "Thane"] },
  { code: "IN-OR", name: "Odisha", cities: ["Bhubaneswar", "Cuttack", "Rourkela", "Puri"] },
  { code: "IN-PB", name: "Punjab", cities: ["Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Mohali"] },
  { code: "IN-RJ", name: "Rajasthan", cities: ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer"] },
  { code: "IN-TN", name: "Tamil Nadu", cities: ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem"] },
  { code: "IN-TG", name: "Telangana", cities: ["Hyderabad", "Warangal", "Nizamabad", "Karimnagar", "Khammam", "Secunderabad"] },
  { code: "IN-UT", name: "Uttarakhand", cities: ["Dehradun", "Haridwar", "Rishikesh"] },
  { code: "IN-UP", name: "Uttar Pradesh", cities: ["Lucknow", "Kanpur", "Varanasi", "Agra", "Noida", "Prayagraj"] },
  { code: "IN-WB", name: "West Bengal", cities: ["Kolkata", "Howrah", "Siliguri", "Durgapur"] },
]

export const findState = (code?: string | null) => INDIA_STATES.find((s) => s.code === code)
