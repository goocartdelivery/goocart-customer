import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { Icon } from "@/components/Icon";
import { RideMapPreview } from "@/components/RideMapPreview";
import { PrimaryButton } from "@/components/PrimaryButton";
import { BookingSuccessModal } from "@/components/BookingSuccessModal";
import { EmptyState } from "@/components/EmptyState";
import { GooCartLoader } from "@/components/GooCartLoader";
import { RemoteImage } from "@/components/RemoteImage";
import { serviceMeta } from "@/constants/services";
import { FarePreview, serviceOrderService, ServicePricing, ServiceProduct, getActiveJobOrder, ServiceOrder } from "@/services/ServiceOrderService";
import { useAuthStore } from "@/store/useAuthStore";
import { useLocationStore } from "@/store/useLocationStore";
import { useRideBookingStore } from "@/store/useRideBookingStore";
import { storeProductRef, useStoreCartBill, useStoreCartStore } from "@/store/useStoreCartStore";
import { useProductDetailStore } from "@/store/useProductDetailStore";
import { ServiceType } from "@/types";
import { colors, radius, spacing, typography } from "@/theme";
import { hasCustomerQuantityChoices } from "@/utils/productQuantity";

const API_KEY:Record<ServiceType,string>={FOOD:"FOOD",GROCERY:"GROCERY",VEGETABLES:"VEGETABLES",MART:"MART",MEDICINE:"MEDICINE",MEAT:"MEAT",BIKE_TAXI:"BIKE_TAXI",PARCEL:"PARCEL"};

export default function ServiceScreen(){
  const {type,couponCode:couponCodeParam,search:searchParam}=useLocalSearchParams<{type:ServiceType;couponCode?:string|string[];search?:string|string[]}>();
  const service=(type||"GROCERY") as ServiceType;
  const meta=serviceMeta(service);
  const user=useAuthStore((s)=>s.user);
  const token=useAuthStore((s)=>s.token);
  const location=useLocationStore((s)=>s.selected);
  const pickup=useRideBookingStore((s)=>s.pickup);
  const drop=useRideBookingStore((s)=>s.drop);
  const setPickup=useRideBookingStore((s)=>s.setPickup);
  const [products,setProducts]=useState<ServiceProduct[]|null>(null);
  const [pricing,setPricing]=useState<ServicePricing|null>(null);
  const storeItems = useStoreCartStore((s) => s.items);
  const storeAdd = useStoreCartStore((s) => s.addItem);
  const storeUpdate = useStoreCartStore((s) => s.updateQty);
  const storeBill = useStoreCartBill();
  const openProduct = useProductDetailStore((s) => s.open);
  const [packageType,setPackageType]=useState("Small package");
  const [searchQuery,setSearchQuery]=useState("");
  const [couponCode,setCouponCode]=useState(typeof couponCodeParam==="string"?couponCodeParam:"");
  const [preview,setPreview]=useState<FarePreview|null>(null);
  const [previewFor,setPreviewFor]=useState<string|null>(null);
  const [checkingFare,setCheckingFare]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [bookingConfirmation,setBookingConfirmation]=useState<{reference:string;total:number}|null>(null);
  const [activeJob,setActiveJob]=useState<ServiceOrder|null>(null);
  const [checkingActiveJob,setCheckingActiveJob]=useState(true);
  const fareRequestSeq=useRef(0);
  const isJob=service==="BIKE_TAXI"||service==="PARCEL";
  const tripKey=`${pickup?.latitude},${pickup?.longitude}|${drop?.latitude},${drop?.longitude}`;
  const previewKey=`${tripKey}|${couponCode.trim().toUpperCase()}`;
  const previewIsCurrent=preview!==null&&previewFor===previewKey;
  const visibleProducts = (products ?? []).filter((product) => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return true;
    return [product.name, product.description, product.vendorName, product.category, product.unit ?? ""]
      .some((value) => value.toLowerCase().includes(query));
  });

  useEffect(()=>{
    setCouponCode(typeof couponCodeParam==="string"?couponCodeParam:"");
  },[couponCodeParam]);

  useEffect(()=>{
    if(typeof searchParam==="string") setSearchQuery(searchParam);
  },[searchParam]);

  useEffect(()=>{
    if(!isJob||!user||!token){setActiveJob(null);setCheckingActiveJob(false);setError("");return;}
    let cancelled=false;
    setCheckingActiveJob(true);
    getActiveJobOrder().then((order)=>{if(!cancelled)setActiveJob(order);})
      .catch(()=>{if(!cancelled)setError("Could not verify your active ride or parcel. Try again before booking.");})
      .finally(()=>{if(!cancelled)setCheckingActiveJob(false);});
    return()=>{cancelled=true;};
  },[isJob,user,token]);

  // Default pickup to the app's already-selected general location so a rider
  // who already set "Home"/"Work" doesn't have to place the pickup pin from
  // scratch — they can still tap to adjust it precisely on the map.
  useEffect(()=>{
    if(isJob&&!pickup&&location?.latitude!=null&&location.longitude!=null){
      setPickup({latitude:location.latitude,longitude:location.longitude,address:location.address||`${location.label}, ${location.city}`});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[isJob,location]);

  useEffect(()=>{let cancelled=false;(async()=>{try{const config=await serviceOrderService.configuration();const enabled=config.services.find((row)=>row.key===API_KEY[service])?.enabled!==false;if(!enabled)throw new Error(`${meta.label} is temporarily unavailable.`);if(isJob){if(!cancelled)setPricing(config.pricing.find((row)=>row.service===meta.label)||null);}else{const rows=await serviceOrderService.products(API_KEY[service]);if(!cancelled)setProducts(rows);}setError("");}catch(e){if(!cancelled){setError(e instanceof Error?e.message:"Could not load this service");setProducts([]);}}})();return()=>{cancelled=true;};},[isJob,meta.label,service]);

  // Re-quote whenever pickup/drop change so the fare never sticks to an old trip.
  useEffect(()=>{
    if(!isJob)return;
    if(!pickup||!drop){setPreview(null);setPreviewFor(null);return;}
    if(previewFor===previewKey)return;
    setPreview(null);setError("");
    const seq=++fareRequestSeq.current;
    setCheckingFare(true);
    void(async()=>{
      try{
        const result=await serviceOrderService.farePreview(API_KEY[service],pickup.address,drop.address,pickup,drop,couponCode);
        if(fareRequestSeq.current!==seq)return;
        setPreview(result);setPreviewFor(previewKey);
      }catch(e){
        if(fareRequestSeq.current!==seq)return;
        setPreview(null);setPreviewFor(null);
        setError(e instanceof Error?e.message:"Could not calculate a fare for these locations");
      }finally{
        if(fareRequestSeq.current===seq)setCheckingFare(false);
      }
    })();
  },[isJob,pickup,drop,tripKey,previewKey,previewFor,service,couponCode]);

  const storeCount = storeItems.reduce((sum, i) => sum + i.quantity, 0);
  const qtyFor = (id: string) => storeItems.filter((i) => i.productId === id && !i.comboPackId).reduce((sum, i) => sum + i.quantity, 0);
  const change = (id: string, by: number) => {
    if (by > 0) {
      const p = products?.find((x) => x.id === id);
      if (p && hasCustomerQuantityChoices(p)) { openProduct(p); return; }
      if (p && p.stock > qtyFor(id)) storeAdd(storeProductRef(p));
      return;
    }
    const line = storeItems.find((i) => i.productId === id);
    if (line) storeUpdate(line.lineId, -1);
  };

  // Distance and fare are never guessed on-device — the server calculates
  // them from the map-picked pickup/drop coordinates, so what's shown here
  // is exactly what booking will charge.
  const checkFare=async()=>{
    if(!pickup||!drop){setError("Set both a pickup and drop location.");return;}
    const seq=++fareRequestSeq.current;
    setCheckingFare(true);setError("");
    try{
      const result=await serviceOrderService.farePreview(API_KEY[service],pickup.address,drop.address,pickup,drop,couponCode);
      if(fareRequestSeq.current!==seq)return;
      setPreview(result);setPreviewFor(previewKey);
    }catch(e){
      if(fareRequestSeq.current!==seq)return;
      setPreview(null);setPreviewFor(null);setError(e instanceof Error?e.message:"Could not calculate a fare for these locations");
    }
    finally{if(fareRequestSeq.current===seq)setCheckingFare(false);}
  };
  const book=async()=>{
    if(!user){router.push({pathname:"/login",params:{returnTo:`/service/${service}`}});return;}
    if(isJob&&(!pickup||!drop)){setError("Set both a pickup and drop location.");return;}
    if(!isJob){router.push("/checkout/store");return;}
    setBusy(true);setError("");
    try{
      const existingJob=await getActiveJobOrder();
      if(existingJob){setActiveJob(existingJob);setError(`You already have an active ${existingJob.service.toLowerCase()}. Complete or cancel it before booking another ride or parcel.`);return;}
      const order=await serviceOrderService.place({
        service:API_KEY[service],pickup:pickup!.address,drop:drop!.address,packageType,
        pickupLatitude:pickup!.latitude,pickupLongitude:pickup!.longitude,
        dropLatitude:drop!.latitude,dropLongitude:drop!.longitude,
        ...(couponCode.trim()?{couponCode:couponCode.trim().toUpperCase()}:{}),
      });
      setBookingConfirmation({reference:order.reference,total:order.total});
      setPreview(null);setPreviewFor(null);
    }catch(e){setError(e instanceof Error?e.message:"Could not place this request");}
    finally{setBusy(false);}
  };

  return <SafeAreaView style={styles.safe} edges={["top"]}><View style={styles.header}><Pressable style={styles.backButton} onPress={()=>router.back()} accessibilityRole="button" accessibilityLabel="Back"><Icon name="back" size={20} color={colors.text}/></Pressable><View style={styles.headerCopy}><Text style={typography.h2}>{meta.label}</Text><Text style={typography.caption}>{isJob ? (service === "PARCEL" ? "Door-to-door delivery, priced before you book" : "A quick ride with a fare confirmed upfront") : "Live pricing and availability near you"}</Text></View>{isJob?<View style={[styles.headerIcon,{backgroundColor:service === "PARCEL" ? "#E4F1FB" : "#FEF9C3"}]}><Icon name={service === "PARCEL" ? "parcel" : "bike"} size={20} color={service === "PARCEL" ? "#1E64A8" : "#A16207"}/></View>:null}</View><KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":"height"} style={{flex:1}}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    {error&&!isJob?<Text style={styles.error}>{error}</Text>:null}
    {isJob?<View style={[styles.card,styles.jobCard,{borderTopColor:service === "PARCEL" ? "#2B82D9" : "#EAB308"}]}>
      <View style={styles.cardHeading}><View style={styles.headingCopy}><Text style={styles.cardTitle}>{service === "PARCEL" ? "Send a parcel" : "Plan your ride"}</Text><Text style={styles.cardSubtitle}>Your price updates when the route changes.</Text></View><View style={[styles.livePill,{backgroundColor:service === "PARCEL" ? "#E4F1FB" : "#FEF9C3"}]}><View style={[styles.liveDot,{backgroundColor:service === "PARCEL" ? "#2B82D9" : "#A16207"}]}/><Text style={[styles.liveLabel,{color:service === "PARCEL" ? "#1E64A8" : "#A16207"}]}>LIVE PRICING</Text></View></View>
      <Text style={styles.routeCaption}>PICKUP & DROP-OFF</Text>
      <LocationRow label="Pickup" value={pickup} onPress={()=>{setPreview(null);router.push({pathname:"/location-picker",params:{field:"pickup"}});}}/>
      <LocationRow label="Drop" value={drop} onPress={()=>{setPreview(null);router.push({pathname:"/location-picker",params:{field:"drop"}});}}/>
      {couponCode.trim()?<View style={styles.couponPill}><Icon name="offer" size={16} color={colors.primary}/><Text style={styles.couponText}>Offer {couponCode.trim().toUpperCase()} will be checked with your fare</Text><Pressable onPress={()=>{setCouponCode("");setPreview(null);setPreviewFor(null);}} accessibilityRole="button" accessibilityLabel="Remove offer"><Text style={styles.couponRemove}>Remove</Text></Pressable></View>:null}
      {pickup&&drop?<RideMapPreview pickup={pickup} drop={drop} height={165}/>:null}
      {service==="PARCEL"?<Field label="Package type" value={packageType} onChangeText={setPackageType} placeholder="e.g. Small package, Documents"/>:null}
      {activeJob?<View style={styles.activeNotice}><Icon name="time" size={18} color={colors.warning}/><View style={{flex:1,gap:2}}><Text style={styles.activeTitle}>You have an active {activeJob.service.toLowerCase()}</Text><Text style={styles.cardSubtitle}>Complete it before booking another.</Text></View><Text onPress={()=>router.push({pathname:"/(tabs)/activity",params:{tab:activeJob.service.toLowerCase().includes("parcel")?"PARCELS":"RIDES"}})} style={styles.activeAction}>VIEW</Text></View>:null}
      {error?<View style={styles.errorBox}><Icon name="alert" size={16} color={colors.error}/><Text style={styles.error}>{error}</Text></View>:null}
      {previewIsCurrent&&preview&&!activeJob?<View style={styles.quote}>
        <View>
          <Text style={styles.quoteDistance}>{preview.distanceKm} km route</Text>
          <Text style={styles.quoteBreakdown}>₹{preview.baseFare} base · ₹{preview.perKm}/km · ₹{preview.platformFee} fee</Text>
          {preview.coupon?.applied?<Text style={styles.couponApplied}>{preview.coupon.label} · saved ₹{preview.coupon.discount}</Text>:null}
        </View>
        <Text style={styles.quoteTotal}>₹{preview.total}</Text>
      </View>:<Text style={typography.caption}>Check the fare before booking — distance is calculated from your addresses.</Text>}
      <PrimaryButton label={checkingFare?"Checking fare…":"Get live fare"} variant="outline" onPress={()=>void checkFare()} disabled={checkingFare||!pricing||!pickup||!drop}/>
      <PrimaryButton label={busy?"Booking…":user?`Book ${meta.label}`:"Sign in to book"} onPress={()=>void book()} disabled={busy||!previewIsCurrent||checkingActiveJob||!!activeJob}/>
    </View>:
    products===null?<GooCartLoader compact label={`Loading ${meta.label.toLowerCase()} products…`}/>:products.length===0?<EmptyState icon={meta.icon} title={`No ${meta.label.toLowerCase()} items available`} copy="We’ll let you know when fresh stock is available."/>:<><View style={styles.searchBox}><Icon name="search" size={17} color={colors.muted}/><TextInput value={searchQuery} onChangeText={setSearchQuery} placeholder={`Search ${meta.label.toLowerCase()} products…`} placeholderTextColor={colors.muted} style={styles.searchInput} returnKeyType="search" accessibilityLabel={`Search ${meta.label.toLowerCase()} products`}/>{searchQuery ? <Pressable onPress={()=>setSearchQuery("")} hitSlop={8} accessibilityLabel="Clear product search"><Text style={styles.clearSearch}>Clear</Text></Pressable> : null}</View>{visibleProducts.length===0?<Text style={styles.noResults}>No {meta.label.toLowerCase()} products match “{searchQuery.trim()}”.</Text>:null}<Text style={typography.eyebrow}>PRODUCTS & STOCK</Text>{visibleProducts.map((product)=><View key={product.id} style={[styles.product, product.stock <= 0 && styles.productUnavailable]}><RemoteImage uri={product.imageUrl} fallbackLabel={product.name} style={styles.productImage}/><View style={styles.productInfo}><Text style={typography.bodyStrong} numberOfLines={2}>{product.name}</Text>
          {product.prescriptionRequired ? <Text style={styles.rxTag}>Rx • PRESCRIPTION REQUIRED</Text> : null}
          <Text style={typography.caption}>{product.vendorName} • {product.description||product.eta}</Text>
          <Text style={[styles.price, product.stock <= 0 && styles.soldOut]}>{product.mrp ? <Text style={styles.mrpStrike}>₹{product.mrp}{product.unit?` • ${product.unit}`:""}  </Text> : null}₹{product.variants?.[0]?.price ?? product.price}{product.variants?.[0] ? ` / ${product.variants[0].unit || product.variants[0].name}` : product.unit ? ` / ${product.unit}` : ""} • {product.stock <= 0 ? "Out of stock" : product.stock <= 5 ? `Only ${product.stock} left` : `${product.stock} in stock`}</Text></View><View style={styles.stepper}>{qtyFor(product.id)>0?<Pressable onPress={()=>change(product.id,-1)} accessibilityLabel={`Decrease ${product.name}`}><Text style={styles.step}>−</Text></Pressable>:null}<Text style={typography.bodyStrong}>{qtyFor(product.id)}</Text><Pressable disabled={product.stock<=qtyFor(product.id)} onPress={()=>change(product.id,1)} accessibilityLabel={`Add ${product.name}`}><Text style={[styles.step,product.stock<=qtyFor(product.id)&&styles.soldOut]}>+</Text></Pressable></View></View>)}<View style={styles.checkout}><View><Text style={typography.caption}>{storeCount} item{storeCount===1?"":"s"} in Store Cart</Text><Text style={typography.h3}>₹{storeBill.total}</Text></View><PrimaryButton label={busy?"Placing…":user?"Proceed to Checkout":"Sign in"} onPress={()=>void book()} disabled={busy||storeCount===0}/></View></>}
  </ScrollView></KeyboardAvoidingView><BookingSuccessModal visible={bookingConfirmation!==null} title={service==="PARCEL"?"Parcel booked":"Ride booked"} reference={bookingConfirmation?.reference??""} amount={bookingConfirmation?.total??0} onClose={()=>setBookingConfirmation(null)} onViewActivity={()=>router.replace("/(tabs)/activity")}/></SafeAreaView>;
}

function Field({label,...props}:{label:string}&React.ComponentProps<typeof TextInput>){return <View style={styles.field}><Text style={typography.captionStrong}>{label}</Text><TextInput style={styles.input} placeholderTextColor={colors.muted} {...props}/></View>}

// Tappable row that opens the map-based picker (location-picker.tsx) instead
// of free-typed text — the Rapido/Ola-style pin-on-a-map flow, and the
// coordinates it returns are exact, so the server never has to guess an
// address's location from text.
function LocationRow({label,value,onPress}:{label:string;value:{address:string}|null;onPress:()=>void}){
  return <Pressable style={styles.locationRow} onPress={onPress} accessibilityRole="button">
    <View style={[styles.locationDot,label==="Drop"&&styles.locationDotDrop]}/>
    <View style={{flex:1}}>
      <Text style={typography.captionStrong}>{label}</Text>
      <Text style={value?styles.locationValue:styles.locationPlaceholder} numberOfLines={1}>{value?value.address:`Tap to set ${label.toLowerCase()} location`}</Text>
    </View>
    <Icon name="forward" size={18} color={colors.muted}/>
  </Pressable>;
}

const styles=StyleSheet.create({
  safe:{flex:1,backgroundColor:colors.background},
  header:{flexDirection:"row",alignItems:"center",gap:spacing.md,padding:spacing.lg,backgroundColor:colors.surface,borderBottomWidth:1,borderBottomColor:colors.border},
  backButton:{width:40,height:40,borderRadius:20,backgroundColor:colors.background,alignItems:"center",justifyContent:"center"},
  headerCopy:{flex:1,gap:3},
  headerIcon:{width:42,height:42,borderRadius:radius.md,alignItems:"center",justifyContent:"center"},
  content:{padding:spacing.xl,gap:spacing.md,paddingBottom:120,width:"100%",maxWidth:780,alignSelf:"center"},
  searchBox:{height:48,flexDirection:"row",alignItems:"center",gap:spacing.sm,borderWidth:1,borderColor:colors.border,borderRadius:radius.pill,paddingHorizontal:spacing.md,backgroundColor:colors.surface},
  searchInput:{flex:1,height:"100%",...typography.body,color:colors.text,paddingVertical:0},
  clearSearch:{...typography.captionStrong,color:colors.primary},
  noResults:{...typography.caption,color:colors.muted,textAlign:"center",paddingVertical:spacing.md},
  card:{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:radius.lg,padding:spacing.lg,gap:spacing.md},
  jobCard:{borderTopWidth:4,borderTopLeftRadius:radius.xl,borderTopRightRadius:radius.xl},
  cardHeading:{flexDirection:"row",alignItems:"center",gap:spacing.md},
  headingCopy:{flex:1,gap:3},
  cardTitle:{...typography.h2,fontSize:18},
  cardSubtitle:{...typography.caption,color:colors.muted},
  livePill:{flexDirection:"row",alignItems:"center",gap:5,paddingHorizontal:spacing.sm,paddingVertical:6,borderRadius:radius.pill},
  liveDot:{width:6,height:6,borderRadius:3},
  liveLabel:{fontSize:9,fontWeight:"900",letterSpacing:0.5},
  routeCaption:{fontSize:10,fontWeight:"900",letterSpacing:1,color:colors.muted,marginTop:spacing.xs},
  field:{gap:6},
  input:{height:50,borderWidth:1,borderColor:colors.border,borderRadius:radius.md,paddingHorizontal:spacing.md,color:colors.text,backgroundColor:colors.background},
  locationRow:{flexDirection:"row",alignItems:"center",gap:spacing.md,borderWidth:1,borderColor:colors.border,borderRadius:radius.md,padding:spacing.md,backgroundColor:colors.background,minHeight:62},
  locationDot:{width:10,height:10,borderRadius:5,backgroundColor:colors.primary},
  locationDotDrop:{backgroundColor:colors.dark,borderRadius:2},
  locationValue:{...typography.body,color:colors.text,marginTop:2},
  locationPlaceholder:{...typography.body,color:colors.muted,marginTop:2},
  quote:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",backgroundColor:colors.successMuted,borderWidth:1,borderColor:"#BBE5C7",borderRadius:radius.lg,padding:spacing.lg,gap:spacing.md},
  quoteDistance:{...typography.captionStrong,color:colors.success},
  quoteBreakdown:{...typography.caption,color:colors.muted,marginTop:4},
  quoteTotal:{fontSize:26,fontWeight:"900",color:colors.text},
  couponPill:{minHeight:42,flexDirection:"row",alignItems:"center",gap:spacing.sm,paddingHorizontal:spacing.md,borderRadius:radius.md,backgroundColor:colors.primaryMuted},
  couponText:{...typography.captionStrong,color:colors.text,flex:1},
  couponRemove:{...typography.captionStrong,color:colors.primary},
  couponApplied:{...typography.captionStrong,color:colors.success,marginTop:4},
  activeNotice:{flexDirection:"row",alignItems:"center",gap:spacing.sm,padding:spacing.md,borderRadius:radius.md,borderWidth:1,borderColor:colors.warningMuted,backgroundColor:"#FFFBEB"},
  activeTitle:{...typography.captionStrong,color:colors.text},
  activeAction:{...typography.captionStrong,fontSize:10,color:colors.primary},
  errorBox:{flexDirection:"row",alignItems:"flex-start",gap:spacing.sm,padding:spacing.md,borderRadius:radius.md,backgroundColor:colors.errorMuted},
  product:{flexDirection:"row",alignItems:"center",gap:spacing.md,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:radius.lg,padding:spacing.lg},
  productUnavailable:{opacity:0.78},
  productInfo:{flex:1,minWidth:0},
  soldOut:{color:colors.error},
  productImage:{width:56,height:56,borderRadius:radius.sm},
  price:{...typography.captionStrong,color:colors.primary,marginTop:5},
  rxTag:{fontSize:9,fontWeight:"800",color:"#0E9F6E",marginTop:2,letterSpacing:0.2},
  mrpStrike:{...typography.caption,color:colors.muted,textDecorationLine:"line-through"},
  stepper:{flexDirection:"row",alignItems:"center",gap:spacing.md},
  step:{fontSize:22,color:colors.primary,fontWeight:"800",padding:6},
  checkout:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:spacing.md,backgroundColor:colors.dark,borderRadius:radius.lg,padding:spacing.lg},
  error:{...typography.caption,color:colors.error,fontWeight:"700",flex:1},
});
