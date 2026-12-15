# Customer API Mapping

| Customer flow | App integration | Current backend interface |
| --- | --- | --- |
| Session and sign-in | `useAuthStore`, MSG91/Firebase flows | `/api/v1/auth/token`, `/api/v1/auth/msg91`, `/api/v1/auth/logout` |
| Saved addresses | `useAddressStore` | `/api/v1/customer/addresses` (GET/POST/PATCH/DELETE) |
| Service availability and fares | `ServiceOrderService`, `useBackendServicesStore` | `/api/v1/customer/services`, `/api/v1/customer/services/fare-preview` |
| Store products and categories | `ServiceOrderService`, `useServiceHomeStore` | `/api/v1/customer/services/:key/products`, `/api/v1/customer/services/:key/categories` |
| Ordered service shelves | `ServiceOrderService` (gated by `EXPO_PUBLIC_ADMIN_CATALOG_ORDERING`) | `/api/v1/customer/catalog-categories` |
| Restaurant catalog and menus | `RestaurantService`, Food screens | `/api/v1/catalog/restaurants`, `/api/v1/catalog/restaurants/:id`, `/api/v1/catalog/search`, `/api/v1/catalog/dishes` |
| Banners and coupons | `BannerService`, `CouponService`, catalog store | `/api/v1/catalog/banners`, `/api/v1/catalog/coupons` |
| Pricing display | Pricing store | `/api/v1/catalog/pricing-settings` |
| Food orders | Order store and checkout | `/api/v1/orders` and order transition/cancel endpoints |
| Store, ride and parcel orders | `ServiceOrderService` | `/api/v1/customer/service-orders` |
| Ratings and support | Rating and support services | `/api/v1/customer/ratings`, `/api/v1/customer/support-tickets` |
| Push registration | Push service | `/api/v1/notifications/register-device`, `/api/v1/notifications/unregister-device` |
| Configuration version | Not currently consumed by the customer app | `/api/v1/configuration` |
| Location-to-branch resolution | Not present in the customer app | No customer resolver route found in the current backend source |

## Branch context contract required

The backend middleware accepts a branch through the `x-goocart-branch` header and derives the tenant from that active branch. The app needs a customer endpoint that accepts selected coordinates, resolves the nearest serviceable active branch, and returns its branch ID and serviceability. The app can then attach that branch ID to subsequent requests. The app must not accept a tenant ID as client authority.
