import redOnionImg from "@/assets/crops/red-onion.jpg";
import vineTomatoImg from "@/assets/crops/vine-tomato.jpg";
import sharbatiWheatImg from "@/assets/crops/sharbati-wheat.jpg";
import alphonsoMangoImg from "@/assets/crops/alphonso-mango.jpg";
import tenderOkraImg from "@/assets/crops/tender-okra.jpg";
import chipsonaPotatoImg from "@/assets/crops/chipsona-potato.jpg";
import produceBasket from "@/assets/produce-basket.jpg";

export function getCropImage(cropName: string, photoDataUrl?: string): string {
  if (photoDataUrl && photoDataUrl.trim().length > 10) {
    return photoDataUrl;
  }
  const lower = cropName.toLowerCase();
  if (lower.includes("onion") || lower.includes("कांदा") || lower.includes("प्याज")) {
    return redOnionImg;
  }
  if (lower.includes("tomato") || lower.includes("टमाटर") || lower.includes("टोमॅटो")) {
    return vineTomatoImg;
  }
  if (lower.includes("wheat") || lower.includes("grain") || lower.includes("गेहूं")) {
    return sharbatiWheatImg;
  }
  if (lower.includes("mango") || lower.includes("हापूस") || lower.includes("आम")) {
    return alphonsoMangoImg;
  }
  if (lower.includes("okra") || lower.includes("bhindi") || lower.includes("भिंडी")) {
    return tenderOkraImg;
  }
  if (lower.includes("potato") || lower.includes("आलू") || lower.includes("बटाटा")) {
    return chipsonaPotatoImg;
  }
  return produceBasket;
}

export const HERO_PREVIEW_IMAGE = vineTomatoImg;
