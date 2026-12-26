import {
  Bus01Icon,
  Dumbbell01Icon,
  FlashIcon,
  Home01Icon,
  Invoice01Icon,
  MedicineBottle01Icon,
  Motorbike01Icon,
  School01Icon,
  ShoppingBag01Icon,
  ShoppingBasket01Icon,
  SmartPhone01Icon,
  SpoonAndForkIcon,
  Tv01Icon,
  UserGroupIcon,
  Wifi01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { MoneyIcon } from "./brand";
import type { CalendarItem } from "./calendar-month";

/** People name their own bills, so the picture comes from the words in the name. The first match wins. */
const pictures: [RegExp, IconSvgElement][] = [
  [/\brent|house|\bhome|किराया|घर|అద్దె|ఇల్లు/i, Home01Icon],
  [/parent|family|mother|father|परिवार|माता|కుటుంబ|అమ్మ|నాన్న/i, UserGroupIcon],
  [/bike|car\b|vehicle|scooter|बाइक|गाड़ी|బైక్|కారు/i, Motorbike01Icon],
  [/electric|power|gas|बिजली|కరెంటు/i, FlashIcon],
  [/internet|wi-?fi|broadband|इंटरनेट|ఇంటర్నెట్/i, Wifi01Icon],
  [/gym|fitness|yoga|जिम|జిమ్/i, Dumbbell01Icon],
  [/stream|netflix|prime|hotstar|\btv\b|spotify/i, Tv01Icon],
  [/phone|mobile|recharge|फ़ोन|मोबाइल|ఫోన్|మొబైల్/i, SmartPhone01Icon],
  [/eating|food|lunch|dinner|restaurant|खाना|భోజనం|తిండి/i, SpoonAndForkIcon],
  [/grocer|vegetable|milk|किराना|కిరాణా/i, ShoppingBasket01Icon],
  [/shopping|clothes|खरीदारी|షాపింగ్/i, ShoppingBag01Icon],
  [/transport|bus|metro|cab|petrol|fuel|सफ़र|ప్రయాణ/i, Bus01Icon],
  [/school|college|fees|tuition|स्कूल|फ़ीस|స్కూల్|ఫీజు/i, School01Icon],
  [/medic|doctor|health|insurance|दवा|बीमा|మందులు|బీమా/i, MedicineBottle01Icon],
];

export function ItemIcon({ item, size = 18 }: { item: CalendarItem; size?: number }) {
  if (item.kind !== "out") return <MoneyIcon kind={item.kind} size={size} />;
  const picture = pictures.find(([words]) => words.test(item.name))?.[1] ?? Invoice01Icon;
  return <HugeiconsIcon icon={picture} size={size} strokeWidth={2} aria-hidden="true" className="icon" />;
}
