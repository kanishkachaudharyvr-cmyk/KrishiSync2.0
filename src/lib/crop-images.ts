import heroFarm from "@/assets/hero-farm.jpg";
import produceBasket from "@/assets/produce-basket.jpg";
import deliveryImg from "@/assets/delivery.jpg";
import farmerPortrait from "@/assets/farmer-portrait.jpg";

export function getCropImage(cropName: string, photoDataUrl?: string): string {
  if (photoDataUrl && photoDataUrl.trim().length > 10) {
    return photoDataUrl;
  }
  const lower = cropName.toLowerCase();
  if (lower.includes("tomato") || lower.includes("okra")) return produceBasket;
  if (lower.includes("onion") || lower.includes("potato")) return farmerPortrait;
  if (lower.includes("wheat") || lower.includes("grain")) return heroFarm;
  if (lower.includes("mango") || lower.includes("banana") || lower.includes("milk")) return deliveryImg;
  return produceBasket;
}

export const HERO_PREVIEW_IMAGE = produceBasket;
