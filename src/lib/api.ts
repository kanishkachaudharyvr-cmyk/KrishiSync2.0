export type ProduceListing = {
  id: number;
  farmer_id: number;
  farmer_name: string;
  crop_name: string;
  local_name: string;
  category: string;
  emoji: string;
  quantity_kg: number;
  unit: string;
  price_per_kg: number;
  mandi_benchmark_per_kg: number;
  quality_grade: string;
  shelf_life_days: number;
  ai_confidence: number;
  ai_grade_notes: string;
  analysis_mode: string;
  is_sample?: boolean;
  photo_data_url: string;
  village: string;
  lat: number;
  lng: number;
  harvested_label: string;
  organic: boolean;
  route_cluster_id: number | null;
  status: string;
};

export type DirectOrder = {
  id: number;
  order_code: string;
  listing_id: number;
  crop_name: string;
  farmer_id: number;
  farmer_name: string;
  buyer_name: string;
  buyer_type: string;
  quantity_kg: number;
  subtotal_farmer_payout: number;
  platform_logistics_fee: number;
  total_payment: number;
  delivery_address: string;
  delivery_slot: string;
  status: "Packing" | "In Transit" | "Delivered";
  is_sample?: boolean;
  order_date: string;
};

export type PooledRoute = {
  id: number;
  corridor_name: string;
  hub_destination: string;
  pickup_window: string;
  total_weight_kg: number;
  farmer_count: number;
  lot_count: number;
  solo_freight_per_kg: number;
  pooled_freight_per_kg: number;
  savings_percent: number;
  co2_saved_kg: number;
  stops: Array<{
    lot_id: number;
    farmer_name: string;
    village: string;
    crop_name: string;
    quantity_kg: number;
    lat: number;
    lng: number;
  }>;
  status: string;
};

export type WeatherInfo = {
  location: string;
  temperature_c: number;
  humidity_pct: number;
  rain_probability_72h: number;
  spoilage_risk: "LOW" | "MODERATE" | "HIGH";
  alert: string;
  advisory: string;
  source: string;
};

export type DashboardData = {
  status: string;
  active_farmer: {
    id: number;
    full_name: string;
    village: string;
    state: string;
    preferred_language: string;
    payout_upi: string;
  };
  platform_metrics: {
    active_farmers: number;
    active_lots: number;
    total_orders: number;
    platform_gmv_inr: number;
    platform_fee_revenue_inr: number;
    avg_buyer_savings_pct: number;
    avg_pooled_freight_savings_pct: number;
    farmer_direct_revenue_inr: number;
    farmer_orders_count: number;
  };
  marketplace_listings: ProduceListing[];
  recent_orders: DirectOrder[];
  inventory: Array<{ id: number; item_name: string; quantity: number; unit: string }>;
  market_references: Array<{
    id: number;
    mandi_name: string;
    city: string;
    state: string;
    base_price_quintal: number;
  }>;
  pooled_routes: PooledRoute[];
  weather: WeatherInfo;
  data_status?: {
    has_sample_fixtures: boolean;
    sample_lots_count: number;
    sample_orders_count: number;
    verified_orders_count: number;
    agmarknet_live: boolean;
    ogd_observations_count: number;
    persistence_mode: string;
  };
  waitlist_summary?: {
    total_signups: number;
    latest_signup_at: string | null;
  };
};

export type CropGradingResult = {
  detected_crop: string;
  local_name: string;
  category: string;
  emoji: string;
  quality_grade: string;
  visual_defects: string;
  estimated_shelf_life_days: number;
  recommended_price_per_kg: number;
  mandi_benchmark_per_kg: number;
  routing_recommendation: string;
  ai_grade_notes: string;
  confidence: number;
  retake_recommended?: boolean;
  retake_reason?: string;
  estimated_ai_cost_inr?: number;
  analysis_mode: string;
};

export type ArbitrageChannel = {
  name: string;
  rate_per_kg: number;
  gross_revenue: number;
  deductions: number;
  deduction_note: string;
  net_farmer_payout: number;
};

export type GradeComparisonRow = {
  grade: string;
  recommended_channel: string;
  rate_per_kg: number;
  net_farmer_payout: number;
  net_per_quintal_inr: number;
  apmc_per_quintal_inr: number;
};

export type ArbitrageResult = {
  crop: string;
  quantity_kg: number;
  quality_grade: string;
  mandi_source: string;
  mandi_market?: string;
  mandi_arrival_date?: string;
  is_sample_benchmark?: boolean;
  weather: WeatherInfo;
  channels: ArbitrageChannel[];
  grade_comparison?: GradeComparisonRow[];
  unit_economics?: {
    farmer_net_payout_inr: number;
    buyer_platform_fee_5pct_inr: number;
    pooled_freight_inr: number;
    ai_grade_cost_inr: number;
    gross_buyer_order_inr: number;
  };
  recommended_channel: string;
  net_uplift_inr: number;
  uplift_percent: number;
  recommendation_reason: string;
};

export type HealthStatus = {
  status: string;
  version: string;
  persistence_mode: string;
  ai_capabilities: {
    gemini_vision_and_llm: boolean;
    local_cv_vision_fallback: boolean;
    sarvam_stt_and_tts: boolean;
    open_meteo_live_weather: boolean;
    agmarknet_live_api: boolean;
  };
  model_disclosure?: {
    vision_and_intent_llm: string;
    speech_stt_tts: string;
    weather_telemetry: string;
    mandi_prices: string;
    estimated_ai_cost_per_grade_inr: number;
  };
  data_honesty?: {
    seeded_demo_data_present: boolean;
    agmarknet_live: boolean;
    persistent_postgres: boolean;
  };
};

async function apiFetch<T>(url: string, options: RequestInit = {}, farmerId?: number): Promise<T> {
  const headers = new Headers(options.headers);
  if (farmerId) headers.set("X-Farmer-ID", String(farmerId));
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || data.error || "Request failed");
  }
  return data as T;
}

export function fetchDashboard(farmerId: number): Promise<DashboardData> {
  return apiFetch<DashboardData>("/api/dashboard-data", {}, farmerId);
}

export function fetchHealth(): Promise<HealthStatus> {
  return apiFetch<HealthStatus>("/api/health");
}

export function fetchArbitrage(params: {
  crop: string;
  quantity_kg: number;
  grade: string;
  state: string;
}): Promise<{ status: string; arbitrage: ArbitrageResult }> {
  const qs = new URLSearchParams({
    crop: params.crop,
    quantity_kg: String(params.quantity_kg),
    grade: params.grade,
    state: params.state,
  });
  return apiFetch(`/api/intelligence/arbitrage?${qs.toString()}`);
}

export function gradeCropPhoto(formData: FormData): Promise<{ status: string; grading: CropGradingResult }> {
  return apiFetch("/api/ai/grade-crop", { method: "POST", body: formData });
}

export function createListingApi(
  farmerId: number,
  payload: {
    crop_name: string;
    local_name?: string;
    category?: string;
    quantity_kg: number;
    unit?: string;
    price_per_kg: number;
    mandi_benchmark_per_kg?: number;
    quality_grade?: string;
    shelf_life_days?: number;
    ai_confidence?: number;
    ai_grade_notes?: string;
    analysis_mode?: string;
    photo_data_url?: string;
    organic?: boolean;
  },
) {
  return apiFetch("/api/marketplace/list", { method: "POST", body: JSON.stringify(payload) }, farmerId);
}

export function checkoutBasketApi(payload: {
  buyer_name: string;
  buyer_type: string;
  buyer_phone: string;
  delivery_address: string;
  delivery_slot: string;
  items: Array<{ listing_id: number; quantity_kg: number }>;
}) {
  return apiFetch<{ status: string; orders: unknown[]; total_payment: number; message: string }>(
    "/api/marketplace/buy",
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function updateOrderStatusApi(orderId: number, status: "Packing" | "In Transit" | "Delivered") {
  return apiFetch(`/api/orders/${orderId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function reclusterRoutesApi() {
  return apiFetch("/api/logistics/pool", { method: "POST" });
}

export function registerFarmerApi(payload: {
  phone_number: string;
  full_name: string;
  village: string;
  state: string;
  preferred_language: string;
  land_size_acres: number;
  payout_upi: string;
}) {
  return apiFetch<{
    status: string;
    profile: {
      id: number;
      phone_number: string;
      full_name: string;
      village: string;
      state: string;
      preferred_language: string;
      land_size_acres: number;
      payout_upi: string;
    };
  }>("/api/auth/register", { method: "POST", body: JSON.stringify(payload) });
}

export function fetchWaitlist(): Promise<{
  status: string;
  total_signups: number;
  latest_signup_at: string | null;
}> {
  return apiFetch("/api/waitlist");
}

export function joinWaitlistApi(payload: {
  full_name: string;
  village: string;
  crop: string;
  whatsapp_phone: string;
  role: string;
}) {
  return apiFetch<{
    status: string;
    total_signups: number;
    created_at: string;
    message: string;
  }>("/api/waitlist", { method: "POST", body: JSON.stringify(payload) });
}
