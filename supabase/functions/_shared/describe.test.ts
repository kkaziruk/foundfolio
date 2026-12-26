import { assertEquals } from "jsr:@std/assert@1";
import { isOwnPhoto, readReply } from "./describe.ts";

const categories = [
  { name: "Wallet", is_high_value: true, is_sensitive: false },
  { name: "ID Card", is_high_value: false, is_sensitive: true },
  { name: "Other / Unclassified", is_high_value: false, is_sensitive: false },
];
const reply = (r: object) => readReply(JSON.stringify(r), categories);

Deno.test("matches the category whatever its case", () => {
  assertEquals(reply({ description: "Brown leather wallet", category_name: "wallet " }), {
    description: "Brown leather wallet", category: "Wallet", high_value: true, sensitive: false,
  });
});

Deno.test("an invented category becomes Other", () => {
  assertEquals(reply({ description: "Odd thing", category_name: "Spaceship" })?.category, "Other / Unclassified");
});

Deno.test("the model cannot lower a flag the category carries", () => {
  assertEquals(reply({ description: "University card", category_name: "ID Card", sensitive_detected: false })?.sensitive, true);
});

Deno.test("only a real true raises a flag", () => {
  assertEquals(reply({ description: "Blue scarf", category_name: "Other / Unclassified", sensitive_detected: "no" })?.sensitive, false);
});

Deno.test("long numbers never reach the description", () => {
  assertEquals(reply({ description: "Student card 901 234 567 blue", category_name: "ID Card" })?.description, "Student card blue");
});

Deno.test("a reply that is not JSON is dropped", () => {
  assertEquals(readReply("Sure! Here you go", categories), null);
  assertEquals(readReply("null", categories), null);
});

Deno.test("photos must sit in this campus's folders", () => {
  const host = "https://x.supabase.co", base = `${host}/storage/v1/object/public/item-photos`;
  assertEquals(isOwnPhoto(`${base}/nd/items/a.jpg`, "nd", host), true);
  assertEquals(isOwnPhoto(`${base}/found-reports/nd/a.jpg`, "nd", host), true);
  assertEquals(isOwnPhoto(`${base}/smc/items/a.jpg`, "nd", host), false);
  assertEquals(isOwnPhoto(`${base}/nd/items/../../secret`, "nd", host), false);
  assertEquals(isOwnPhoto("https://evil.example/nd/items/a.jpg", "nd", host), false);
});
