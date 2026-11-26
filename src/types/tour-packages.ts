export type PackageStatus = 'draft' | 'published' | 'archived';
export type DepartureStatus = 'open' | 'filling_fast' | 'sold_out' | 'closed' | 'scheduled' | 'completed' | 'cancelled';

export interface PackageGroupDiscountTier {
  id?: string;
  package_id?: string;
  min_pax: number;
  discount_type: 'percent' | 'flat';
  discount_value: number;
  pax_discount_basis: 'total' | 'per_pax';
  delivery_mode: 'automatic' | 'coupon';
  coupon_code?: string | null;
  combinable?: boolean;
  is_active?: boolean;
}

export interface PackageHighlightItem {
  id?: string;
  text: string;
  sort_order?: number;
}

export interface PackageFactItem {
  id?: string;
  label: string;
  value: string;
  icon?: string;
  sort_order?: number;
}

export interface PackageDayTimelineItem {
  id?: string;
  time: string;
  text: string;
  self_sponsored: boolean;
  sort_order?: number;
}

export interface PackagePlaceItem {
  id?: string;
  name: string;
  image?: string;
  note?: string;
  sort_order?: number;
}

export interface PackageItineraryDayFull {
  id?: string;
  day_number: number; // allows 0 for Departure day
  title: string;
  description?: string;
  meals?: string[];
  stay_details?: string;
  images: string[];
  items: PackageDayTimelineItem[];
  places: PackagePlaceItem[];
}

export interface PackageInclusionItem {
  id?: string;
  type: 'include' | 'exclude';
  text: string;
  icon?: string;
  sort_order?: number;
}

export interface PackageVariantItem {
  id?: string;
  name: string;
  has_meals: boolean;
  description?: string;
  inclusions_override?: string[];
  regular_price: number;
  discounted_price?: number | null;
  badge?: string;
  sort_order?: number;
}

export interface PackageCustomVehicleItem {
  id?: string;
  vehicle_type: 'Sedan' | 'MUV' | 'SUV' | string;
  capacity: number;
  example_model?: string;
  price: number;
  notes?: string;
  enabled: boolean;
}

export interface PackagePickupItem {
  id?: string;
  point_type: 'pickup' | 'drop';
  name: string;
  time?: string;
  map_link?: string;
  landmark?: string;
  sort_order?: number;
}

export interface PackageCarryItem {
  id?: string;
  text: string;
  sort_order?: number;
}

export interface PackageFaqItem {
  id?: string;
  question: string;
  answer: string;
  sort_order?: number;
}

export interface PackageCabInclusion {
  text: string;
  included: boolean;
}

export interface WhyXplorwingItem {
  title: string;
  description: string;
}

export interface TourPackage {
  id: string;
  name: string;
  slug?: string;
  category: string;
  destination: string;
  state?: string;
  departure_city: string;
  start_date: string;
  end_date: string;
  duration: string;
  distance_km?: number | null;
  min_age?: number | null;
  tags?: string[];
  difficulty?: string;
  best_time?: string;
  enquiry_only?: boolean;
  tagline?: string;
  description?: string;
  video_url?: string;
  brochure_url?: string;
  min_capacity: number;
  max_capacity: number;
  adult_price: number;
  child_price?: number;
  single_sharing_price?: number;
  twin_sharing_price?: number;
  extra_person_price?: number;
  inclusions: string[];
  exclusions: string[];
  cover_image?: string;
  custom_enabled?: boolean;
  custom_cab_inclusions?: PackageCabInclusion[];
  captain_name?: string;
  captain_photo?: string;
  captain_bio?: string;
  cancellation_policy?: string;
  refund_policy?: string;
  terms_notes?: string;
  why_xplorwing?: WhyXplorwingItem[];
  meta_title?: string;
  meta_description?: string;
  og_image?: string;
  created_by?: string;
  status: PackageStatus;
  created_at: string;
  updated_at: string;
}

export interface PackageItinerary {
  id: string;
  package_id: string;
  file_url: string;
  file_type: string;
  version: number;
  uploaded_by?: string;
  created_at: string;
}

export interface PackageGallery {
  id: string;
  package_id: string;
  image_url: string;
  is_cover: boolean;
  is_banner: boolean;
  sort_order?: number;
  caption?: string;
  created_at: string;
}

export interface PackageAssignment {
  id: string;
  package_id: string;
  hub_id: string;
  status: 'assigned' | 'published' | 'unpublished';
  assigned_by?: string;
  created_at: string;
  updated_at: string;
  tour_package?: TourPackage;
}

export interface PackageDeparture {
  id: string;
  package_id: string;
  departure_date: string;
  capacity: number;
  booked_seats: number;
  status: DepartureStatus;
  variant_availability?: Record<string, boolean>;
  created_at: string;
  updated_at: string;
}

export interface PackageBooking {
  id: string;
  booking_ref: string;
  package_id: string;
  departure_id?: string;
  user_id?: string;
  hub_id?: string;
  total_amount: number;
  currency: string;
  payment_status: 'pending' | 'partial' | 'completed';
  booking_status: 'confirmed' | 'cancelled' | 'pending';
  variant_name?: string;
  vehicle_type?: string;
  travel_date?: string;
  pax_count?: number;
  pickup_point?: string;
  booking_mode?: 'group' | 'custom';
  created_at: string;
  updated_at: string;
  tour_package?: TourPackage;
}

export interface PackageTraveller {
  id: string;
  booking_id: string;
  name: string;
  age: number;
  gender: string;
  email?: string;
  mobile?: string;
  created_at: string;
}

export interface PackageDocument {
  id: string;
  booking_id: string;
  traveller_id?: string;
  document_type: string;
  file_url: string;
  verified: boolean;
  created_at: string;
}

export interface PackageReview {
  id: string;
  package_id: string;
  user_id?: string;
  author_name: string;
  rating: number;
  comment: string;
  photos?: string[];
  verified_booking?: boolean;
  created_at: string;
}
