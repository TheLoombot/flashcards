const data = [
  ["Alabama", "Montgomery"], ["Alaska", "Juneau", "*Juneau* the capital of Alaska?? :)"], ["Arizona", "Phoenix"], ["Arkansas", "Little Rock"],
  ["California", "Sacramento"], ["Colorado", "Denver"], ["Connecticut", "Hartford"], ["Delaware", "Dover"],
  ["Florida", "Tallahassee"], ["Georgia", "Atlanta"], ["Hawaii", "Honolulu"], ["Idaho", "Boise"],
  ["Illinois", "Springfield"], ["Indiana", "Indianapolis"], ["Iowa", "Des Moines", "*DUH*-moyns"], ["Kansas", "Topeka"],
  ["Kentucky", "Frankfort"], ["Louisiana", "Baton Rouge"], ["Maine", "Augusta"], ["Maryland", "Annapolis"],
  ["Massachusetts", "Boston"], ["Michigan", "Lansing"], ["Minnesota", "Saint Paul"], ["Mississippi", "Jackson"],
  ["Missouri", "Jefferson City"], ["Montana", "Helena"], ["Nebraska", "Lincoln"], ["Nevada", "Carson City"],
  ["New Hampshire", "Concord"], ["New Jersey", "Trenton"], ["New Mexico", "Santa Fe"], ["New York", "Albany"],
  ["North Carolina", "Raleigh"], ["North Dakota", "Bismarck"], ["Ohio", "Columbus"], ["Oklahoma", "Oklahoma City"],
  ["Oregon", "Salem"], ["Pennsylvania", "Harrisburg"], ["Rhode Island", "Providence"], ["South Carolina", "Columbia"],
  ["South Dakota", "Pierre"], ["Tennessee", "Nashville"], ["Texas", "Austin"], ["Utah", "Salt Lake City"],
  ["Vermont", "Montpelier", "*Mont* = mountain: *Mont*pelier, Ver*mont*"], ["Virginia", "Richmond", "confederate rebel capital"], ["Washington", "Olympia"], ["West Virginia", "Charleston"],
  ["Wisconsin", "Madison"], ["Wyoming", "Cheyenne"],
];

export default {
  id: "state-capitals",
  frontLabel: "State", backLabel: "Capital",
  title: "US State Capitals",
  description: "The capital city of each of the 50 US states.",
  cards: data.map(([front, back, mnemonic]) => ({ front, back, mnemonic })),
};
