import os
import json
import datetime
import logging
from sqlalchemy import (
    create_engine,
    Column,
    Integer,
    String,
    Float,
    Boolean,
    Text,
    ForeignKey,
    DateTime,
    UniqueConstraint,
)
from sqlalchemy.orm import declarative_base, sessionmaker, relationship

logger = logging.getLogger("KrishiSync.Models")

Base = declarative_base()


class Farmer(Base):
    __tablename__ = "farmers"

    id = Column(Integer, primary_key=True, index=True)
    phone_number = Column(String, unique=True, index=True, nullable=False)
    full_name = Column(String, nullable=False)
    village = Column(String, nullable=False, default="Nashik, MH")
    state = Column(String, nullable=False, default="Maharashtra")
    lat = Column(Float, default=19.9975)
    lng = Column(Float, default=73.7898)
    preferred_language = Column(String, default="en")
    land_size_acres = Column(Float, default=4.0)
    payout_upi = Column(String, default="farmer@upi")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    inventory_items = relationship("InventoryItem", back_populates="farmer", cascade="all, delete-orphan")
    mandi_orders = relationship("MandiOrder", back_populates="farmer", cascade="all, delete-orphan")
    marketplace_listings = relationship("MarketplaceListing", back_populates="farmer", cascade="all, delete-orphan")
    d2c_orders = relationship("D2COrder", back_populates="farmer", cascade="all, delete-orphan")


class InventoryItem(Base):
    __tablename__ = "inventory_items"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("farmers.id", ondelete="CASCADE"), nullable=False)
    item_name = Column(String, nullable=False)
    quantity = Column(Float, nullable=False)
    unit = Column(String, nullable=False)

    farmer = relationship("Farmer", back_populates="inventory_items")


class MandiOrder(Base):
    __tablename__ = "mandi_orders"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("farmers.id", ondelete="CASCADE"), nullable=False)
    crop_name = Column(String, nullable=False)
    quantity_quintals = Column(Float, nullable=False)
    target_mandi = Column(String, nullable=False)
    estimated_payout = Column(Float, nullable=False)
    status = Column(String, default="In Transit")
    transit_lat = Column(Float, default=19.9975)
    transit_lng = Column(Float, default=73.7898)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    farmer = relationship("Farmer", back_populates="mandi_orders")


class MarketplaceListing(Base):
    __tablename__ = "marketplace_listings"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("farmers.id", ondelete="CASCADE"), nullable=False)
    crop_name = Column(String, nullable=False)
    local_name = Column(String, default="")
    category = Column(String, default="Vegetables")
    emoji = Column(String, default="🌱")
    quantity_kg = Column(Float, nullable=False)
    unit = Column(String, default="kg")
    price_per_kg = Column(Float, nullable=False)
    mandi_benchmark_per_kg = Column(Float, default=40.0)
    quality_grade = Column(String, default="Grade A")
    shelf_life_days = Column(Integer, default=5)
    ai_confidence = Column(Float, default=0.88)
    ai_grade_notes = Column(Text, default="AI verified fresh harvest batch")
    analysis_mode = Column(String, default="seeded")
    photo_data_url = Column(Text, default="")
    village = Column(String, default="Nashik, MH")
    lat = Column(Float, default=19.9975)
    lng = Column(Float, default=73.7898)
    harvested_label = Column(String, default="Today")
    organic = Column(Boolean, default=False)
    route_cluster_id = Column(Integer, nullable=True)
    status = Column(String, default="Active")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    farmer = relationship("Farmer", back_populates="marketplace_listings")
    orders = relationship("D2COrder", back_populates="listing", cascade="all, delete-orphan")


class D2COrder(Base):
    __tablename__ = "d2c_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_code = Column(String, index=True, nullable=False)
    listing_id = Column(Integer, ForeignKey("marketplace_listings.id", ondelete="CASCADE"), nullable=False)
    farmer_id = Column(Integer, ForeignKey("farmers.id", ondelete="CASCADE"), nullable=False)
    buyer_name = Column(String, nullable=False)
    buyer_type = Column(String, default="Household")
    buyer_phone = Column(String, default="")
    quantity_kg = Column(Float, nullable=False)
    subtotal_farmer_payout = Column(Float, nullable=False)
    platform_logistics_fee = Column(Float, nullable=False)
    total_payment = Column(Float, nullable=False)
    delivery_address = Column(String, nullable=False)
    delivery_slot = Column(String, default="Morning (7–10 am)")
    order_date = Column(DateTime, default=datetime.datetime.utcnow)
    status = Column(String, default="Packing")

    listing = relationship("MarketplaceListing", back_populates="orders")
    farmer = relationship("Farmer", back_populates="d2c_orders")


class MandiReference(Base):
    __tablename__ = "mandi_references"

    id = Column(Integer, primary_key=True, index=True)
    mandi_name = Column(String, unique=True, nullable=False)
    city = Column(String, nullable=False)
    state = Column(String, nullable=False)
    lat = Column(Float, default=19.0760)
    lng = Column(Float, default=72.8777)
    base_price = Column(Float, nullable=False)  # Base price per quintal


class PooledRoute(Base):
    __tablename__ = "pooled_routes"

    id = Column(Integer, primary_key=True, index=True)
    corridor_name = Column(String, nullable=False)
    hub_destination = Column(String, nullable=False)
    pickup_window = Column(String, default="Tomorrow, 6:00–9:00 am")
    total_weight_kg = Column(Float, default=0.0)
    farmer_count = Column(Integer, default=1)
    lot_count = Column(Integer, default=1)
    solo_freight_per_kg = Column(Float, default=4.8)
    pooled_freight_per_kg = Column(Float, default=2.1)
    savings_percent = Column(Float, default=56.0)
    co2_saved_kg = Column(Float, default=12.4)
    stops_json = Column(Text, default="[]")
    status = Column(String, default="Scheduled")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class WaitlistEntry(Base):
    """Real farmer/buyer/FPO pilot signups captured via the site (starts empty; never seeded)."""

    __tablename__ = "waitlist_entries"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String, nullable=False)
    village = Column(String, nullable=False)
    crop = Column(String, nullable=False, default="Red Onion")
    whatsapp_phone = Column(String, unique=True, index=True, nullable=False)
    role = Column(String, nullable=False, default="Farmer")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class MandiObservation(Base):
    """Authorized AGMARKNET / OGD daily mandi price observations with full provenance."""

    __tablename__ = "mandi_observations"
    __table_args__ = (
        UniqueConstraint("market", "crop", "variety", "grade", "arrival_date", name="uq_mandi_obs_series"),
    )

    id = Column(Integer, primary_key=True, index=True)
    market = Column(String, index=True, nullable=False)
    district = Column(String, default="")
    state = Column(String, index=True, nullable=False)
    crop = Column(String, index=True, nullable=False)
    variety = Column(String, default="")
    grade = Column(String, default="")
    arrival_date = Column(String, index=True, nullable=False)  # ISO YYYY-MM-DD
    min_inr_quintal = Column(Float, nullable=False)
    modal_inr_quintal = Column(Float, nullable=False)
    max_inr_quintal = Column(Float, nullable=False)
    modal_inr_kg = Column(Float, nullable=False)
    source = Column(String, nullable=False, default="data.gov.in-ogd")
    retrieved_at = Column(String, nullable=False)


SAMPLE_ORDER_CODES = {"KS-2481", "KS-2480", "KS-2478"}


def resolve_database_url() -> tuple[str, str]:
    raw = (
        os.getenv("TEST_POSTGRES_URL")
        or os.getenv("DATABASE_URL")
        or os.getenv("POSTGRES_URL")
        or ""
    ).strip()
    if raw:
        if raw.startswith("postgres://"):
            raw = raw.replace("postgres://", "postgresql://", 1)
        if raw.startswith("sqlite"):
            return raw, "sqlite-custom"
        return raw, "postgresql-persistent"

    is_vercel = "VERCEL" in os.environ or os.name != "nt"
    db_path = "/tmp/krishisync_v2.db" if is_vercel else "krishisync_v2.db"
    mode = "sqlite-ephemeral-tmp" if is_vercel else "sqlite-local"
    return f"sqlite:///{db_path}", mode


DATABASE_URL, DB_PERSISTENCE_MODE = resolve_database_url()

engine_kwargs = {"pool_pre_ping": True}
if DATABASE_URL.startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False}

engine = create_engine(DATABASE_URL, **engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def init_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(MandiReference).count() == 0:
            db.add_all([
                MandiReference(mandi_name="Mumbai APMC (Vashi)", city="Mumbai", state="Maharashtra", lat=19.0760, lng=73.0120, base_price=2450.0),
                MandiReference(mandi_name="Lasalgaon APMC (Nashik)", city="Lasalgaon", state="Maharashtra", lat=20.1422, lng=74.2286, base_price=2200.0),
                MandiReference(mandi_name="Pune APMC (Marketyard)", city="Pune", state="Maharashtra", lat=18.4900, lng=73.8680, base_price=2350.0),
                MandiReference(mandi_name="Azadpur APMC (Delhi)", city="Delhi", state="Delhi", lat=28.7070, lng=77.1770, base_price=2250.0),
                MandiReference(mandi_name="Kolar APMC (Karnataka)", city="Kolar", state="Karnataka", lat=13.1362, lng=78.1291, base_price=1900.0),
                MandiReference(mandi_name="Indore Devi Ahilya Mandi", city="Indore", state="Madhya Pradesh", lat=22.7196, lng=75.8577, base_price=2700.0),
                MandiReference(mandi_name="Agra APMC (UP)", city="Agra", state="Uttar Pradesh", lat=27.1767, lng=78.0081, base_price=1550.0),
                MandiReference(mandi_name="Anand APMC (Gujarat)", city="Anand", state="Gujarat", lat=22.5645, lng=72.9289, base_price=2300.0),
            ])
            db.commit()

        if db.query(Farmer).count() == 0:
            seed_farmers = [
                Farmer(
                    phone_number="9876500001",
                    full_name="Ramesh Patil",
                    village="Nashik, MH",
                    state="Maharashtra",
                    lat=19.9975,
                    lng=73.7898,
                    preferred_language="mr",
                    land_size_acres=4.2,
                    payout_upi="ramesh.patil@upi",
                ),
                Farmer(
                    phone_number="9876500002",
                    full_name="Sunita Jadhav",
                    village="Junnar, MH",
                    state="Maharashtra",
                    lat=19.2087,
                    lng=73.8744,
                    preferred_language="mr",
                    land_size_acres=3.5,
                    payout_upi="sunita.jadhav@upi",
                ),
                Farmer(
                    phone_number="9876500003",
                    full_name="Mohan Verma",
                    village="Indore, MP",
                    state="Madhya Pradesh",
                    lat=22.7196,
                    lng=75.8577,
                    preferred_language="hi",
                    land_size_acres=8.0,
                    payout_upi="mohan.verma@upi",
                ),
                Farmer(
                    phone_number="9876500004",
                    full_name="Kiran Sawant",
                    village="Ratnagiri, MH",
                    state="Maharashtra",
                    lat=16.9902,
                    lng=73.3120,
                    preferred_language="mr",
                    land_size_acres=5.5,
                    payout_upi="kiran.sawant@upi",
                ),
                Farmer(
                    phone_number="9876500005",
                    full_name="Bhavna Desai",
                    village="Anand, GJ",
                    state="Gujarat",
                    lat=22.5645,
                    lng=72.9289,
                    preferred_language="gu",
                    land_size_acres=3.0,
                    payout_upi="bhavna.desai@upi",
                ),
                Farmer(
                    phone_number="9876500006",
                    full_name="Arun Singh",
                    village="Agra, UP",
                    state="Uttar Pradesh",
                    lat=27.1767,
                    lng=78.0081,
                    preferred_language="hi",
                    land_size_acres=6.0,
                    payout_upi="arun.singh@upi",
                ),
            ]
            db.add_all(seed_farmers)
            db.commit()
            for f in seed_farmers:
                db.refresh(f)

            ramesh, sunita, mohan, kiran, bhavna, arun = seed_farmers

            db.add_all([
                InventoryItem(farmer_id=ramesh.id, item_name="Organic Compost", quantity=80.0, unit="bags"),
                InventoryItem(farmer_id=ramesh.id, item_name="Drip Laterals", quantity=12.0, unit="rolls"),
                InventoryItem(farmer_id=ramesh.id, item_name="Crate Packaging", quantity=45.0, unit="crates"),
            ])

            seed_listings = [
                MarketplaceListing(
                    farmer_id=ramesh.id,
                    crop_name="Red Onion",
                    local_name="कांदा / प्याज",
                    category="Vegetables",
                    emoji="🧅",
                    quantity_kg=320.0,
                    unit="kg",
                    price_per_kg=28.0,
                    mandi_benchmark_per_kg=41.0,
                    quality_grade="Grade A",
                    shelf_life_days=14,
                    ai_confidence=0.94,
                    ai_grade_notes="Firm dry outer tunic, uniform medium-large bulb size, zero neck rot.",
                    analysis_mode="seeded",
                    village="Nashik, MH",
                    lat=19.9975,
                    lng=73.7898,
                    harvested_label="2 days ago",
                    organic=False,
                    status="Active",
                ),
                MarketplaceListing(
                    farmer_id=sunita.id,
                    crop_name="Vine Tomato",
                    local_name="टोमॅटो / टमाटर",
                    category="Vegetables",
                    emoji="🍅",
                    quantity_kg=140.0,
                    unit="kg",
                    price_per_kg=34.0,
                    mandi_benchmark_per_kg=52.0,
                    quality_grade="Grade A",
                    shelf_life_days=4,
                    ai_confidence=0.91,
                    ai_grade_notes="Breaker-red stage ideal for 72h transit; low surface blemish (<3%).",
                    analysis_mode="seeded",
                    village="Junnar, MH",
                    lat=19.2087,
                    lng=73.8744,
                    harvested_label="Today",
                    organic=True,
                    status="Active",
                ),
                MarketplaceListing(
                    farmer_id=mohan.id,
                    crop_name="Sharbati Wheat",
                    local_name="शरबती गेहूं",
                    category="Grains",
                    emoji="🌾",
                    quantity_kg=900.0,
                    unit="kg",
                    price_per_kg=39.0,
                    mandi_benchmark_per_kg=55.0,
                    quality_grade="Grade A",
                    shelf_life_days=90,
                    ai_confidence=0.96,
                    ai_grade_notes="Golden plump kernel, low moisture (<11%), clean threshed grain.",
                    analysis_mode="seeded",
                    village="Indore, MP",
                    lat=22.7196,
                    lng=75.8577,
                    harvested_label="1 week ago",
                    organic=True,
                    status="Active",
                ),
                MarketplaceListing(
                    farmer_id=kiran.id,
                    crop_name="Alphonso Mango",
                    local_name="हापूस",
                    category="Fruits",
                    emoji="🥭",
                    quantity_kg=48.0,
                    unit="dozen",
                    price_per_kg=640.0,
                    mandi_benchmark_per_kg=890.0,
                    quality_grade="Grade A",
                    shelf_life_days=6,
                    ai_confidence=0.93,
                    ai_grade_notes="Carbide-free tree-ripened batch; uniform golden-green blush.",
                    analysis_mode="seeded",
                    village="Ratnagiri, MH",
                    lat=16.9902,
                    lng=73.3120,
                    harvested_label="Today",
                    organic=True,
                    status="Active",
                ),
                MarketplaceListing(
                    farmer_id=bhavna.id,
                    crop_name="Tender Okra",
                    local_name="ભીંડા / भिंडी",
                    category="Vegetables",
                    emoji="🌿",
                    quantity_kg=85.0,
                    unit="kg",
                    price_per_kg=42.0,
                    mandi_benchmark_per_kg=60.0,
                    quality_grade="Grade A",
                    shelf_life_days=3,
                    ai_confidence=0.89,
                    ai_grade_notes="Crisp 3-4 inch pods, bright chlorophyll green, harvest-morning snap.",
                    analysis_mode="seeded",
                    village="Anand, GJ",
                    lat=22.5645,
                    lng=72.9289,
                    harvested_label="Yesterday",
                    organic=False,
                    status="Active",
                ),
                MarketplaceListing(
                    farmer_id=arun.id,
                    crop_name="Chipsona Potato",
                    local_name="चिप्सोना आलू",
                    category="Vegetables",
                    emoji="🥔",
                    quantity_kg=640.0,
                    unit="kg",
                    price_per_kg=22.0,
                    mandi_benchmark_per_kg=33.0,
                    quality_grade="Grade B",
                    shelf_life_days=21,
                    ai_confidence=0.87,
                    ai_grade_notes="High dry-matter processing grade; minor soil dust, zero greening.",
                    analysis_mode="seeded",
                    village="Agra, UP",
                    lat=27.1767,
                    lng=78.0081,
                    harvested_label="3 days ago",
                    organic=False,
                    status="Active",
                ),
            ]
            db.add_all(seed_listings)
            db.commit()
            for lst in seed_listings:
                db.refresh(lst)

            # Seed realistic initial orders linked to actual DB listings
            now = datetime.datetime.utcnow()
            db.add_all([
                D2COrder(
                    order_code="KS-2481",
                    listing_id=seed_listings[1].id,
                    farmer_id=sunita.id,
                    buyer_name="Spice Route Kitchen (HoReCa)",
                    buyer_type="Restaurant / HoReCa",
                    buyer_phone="+91 98220 11223",
                    quantity_kg=25.0,
                    subtotal_farmer_payout=850.0,
                    platform_logistics_fee=42.5,
                    total_payment=892.5,
                    delivery_address="Koregaon Park, Pune",
                    delivery_slot="Morning (7–10 am)",
                    order_date=now - datetime.timedelta(hours=6),
                    status="In Transit",
                ),
                D2COrder(
                    order_code="KS-2480",
                    listing_id=seed_listings[0].id,
                    farmer_id=ramesh.id,
                    buyer_name="Hostel 4 Mess Co-op",
                    buyer_type="Hostel / Co-op",
                    buyer_phone="+91 98201 44556",
                    quantity_kg=60.0,
                    subtotal_farmer_payout=1680.0,
                    platform_logistics_fee=84.0,
                    total_payment=1764.0,
                    delivery_address="Powai, Mumbai",
                    delivery_slot="Morning (7–10 am)",
                    order_date=now - datetime.timedelta(days=1),
                    status="Packing",
                ),
                D2COrder(
                    order_code="KS-2478",
                    listing_id=seed_listings[0].id,
                    farmer_id=ramesh.id,
                    buyer_name="Meera Iyer",
                    buyer_type="Household",
                    buyer_phone="+91 98765 43210",
                    quantity_kg=15.0,
                    subtotal_farmer_payout=420.0,
                    platform_logistics_fee=21.0,
                    total_payment=441.0,
                    delivery_address="Baner, Pune",
                    delivery_slot="Evening (5–8 pm)",
                    order_date=now - datetime.timedelta(days=2),
                    status="Delivered",
                ),
            ])
            db.commit()
    except Exception as e:
        db.rollback()
        logger.error(f"DB init error: {e}")
    finally:
        db.close()
