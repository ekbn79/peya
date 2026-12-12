import { PeyaError } from './errors';
import { haversineKm } from './places';
import { estimateFare, RIDE_CLASSES, type FareEstimate, type ParcelSize, type RideClass, type RideService, type RideView, type Stop } from './rides';
import type { PayMethod, PeyaService, ServiceQuote, Txn } from './service';

/**
 * Order from a local shop, pay in the app and have it brought to your door by
 * a kabaza or car courier. Goods are paid to the shop; delivery runs on the
 * ride engine, so the buyer tracks the courier on the map and hands over the
 * delivery code at the door.
 */

export interface CatalogItem {
  id: string;
  shopId: string;
  name: string;
  /** MWK minor units. */
  price: number;
  size: ParcelSize;
}

export interface ShopOutlet extends Stop {
  shopId: string;
  shopName: string;
  city: string;
}

export interface OrderOptions {
  outlets: ShopOutlet[];
  items: CatalogItem[];
}

export interface OrderInput {
  shopId: string;
  items: Array<{ itemId: string; qty: number }>;
  home: Stop;
  rideClass: RideClass;
  method: PayMethod;
}

export interface OrderQuote {
  outlet: ShopOutlet;
  lines: Array<{ itemId: string; name: string; qty: number; price: number; amount: number }>;
  goodsTotal: number;
  parcelSize: ParcelSize;
  delivery: FareEstimate;
  goodsPayment: ServiceQuote;
  deliveryPayment: ServiceQuote;
  /** Home currency total, fees included. */
  total: number;
}

export interface Order {
  id: string;
  userId: string;
  shopId: string;
  shopName: string;
  lines: OrderQuote['lines'];
  goodsTotal: number;
  home: Stop;
  rideId: string;
  goodsTxnId: string;
  refundTxnId?: string;
  createdAt: string;
}

export class OrderService {
  private orders: Order[] = [];
  private seq = 0;
  private idem = new Map<string, string>();

  constructor(
    private readonly peya: PeyaService,
    private readonly rides: RideService,
    private readonly opts: OrderOptions,
    private readonly now: () => Date,
  ) {
    // A cancelled delivery also refunds the goods.
    rides.onRefund((r) => {
      const o = this.orders.find((x) => x.rideId === r.id);
      if (o && !o.refundTxnId) o.refundTxnId = this.refundGoods(o.shopId, o.shopName, o.userId, r.riderName, o.goodsTotal, o.id).id;
    });
  }

  catalog(): Array<{ shopId: string; shopName: string; outlets: ShopOutlet[]; items: CatalogItem[] }> {
    const ids = [...new Set(this.opts.outlets.map((o) => o.shopId))];
    return ids.map((shopId) => ({
      shopId,
      shopName: this.opts.outlets.find((o) => o.shopId === shopId)!.shopName,
      outlets: this.opts.outlets.filter((o) => o.shopId === shopId),
      items: this.opts.items.filter((i) => i.shopId === shopId),
    }));
  }

  quote(input: OrderInput): OrderQuote {
    const outlets = this.opts.outlets.filter((o) => o.shopId === input.shopId);
    if (outlets.length === 0) throw new PeyaError('not_found', 'Shop not found', 404);
    if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 30) throw new PeyaError('bad_request', 'Add 1 to 30 items');
    const outlet = outlets.reduce((best, o) => (dist(o, input.home) < dist(best, input.home) ? o : best));
    const lines = input.items.map(({ itemId, qty }) => {
      const item = this.opts.items.find((i) => i.id === itemId && i.shopId === input.shopId);
      if (!item) throw new PeyaError('not_found', 'That item is not sold here', 404);
      if (!Number.isInteger(qty) || qty < 1 || qty > 50) throw new PeyaError('bad_request', 'Quantity must be 1 to 50');
      return { itemId, name: item.name, qty, price: item.price, amount: item.price * qty, size: item.size };
    });
    const order: ParcelSize[] = ['small', 'medium', 'large'];
    const units = lines.reduce((a, l) => a + l.qty, 0);
    let parcelSize = lines.reduce<ParcelSize>((s, l) => (order.indexOf(l.size) > order.indexOf(s) ? l.size : s), 'small');
    if (parcelSize === 'small' && units > 6) parcelSize = 'medium';
    const info = RIDE_CLASSES[input.rideClass];
    if (!info) throw new PeyaError('bad_request', 'Unknown courier type');
    if (!info.parcels.includes(parcelSize)) throw new PeyaError('parcel_too_big', `${info.label} cannot carry a ${parcelSize} order. Choose a car or van.`);
    const delivery = estimateFare(input.rideClass, outlet, input.home, parcelSize);
    if (delivery.distanceKm > info.maxKm) throw new PeyaError('too_far', `${info.label} delivers up to ${info.maxKm} km`);
    const goodsTotal = lines.reduce((a, l) => a + l.amount, 0);
    const goodsPayment = this.peya.serviceQuote(goodsTotal, input.method);
    const deliveryPayment = this.peya.serviceQuote(delivery.fare, input.method);
    return {
      outlet,
      lines: lines.map(({ size: _s, ...l }) => l),
      goodsTotal,
      parcelSize,
      delivery,
      goodsPayment,
      deliveryPayment,
      total: goodsPayment.totalDebit + deliveryPayment.totalDebit,
    };
  }

  place(userId: string, input: OrderInput, idempotencyKey?: string): { order: Order; ride: RideView } {
    if (idempotencyKey) {
      const prior = this.orders.find((o) => o.id === this.idem.get(`${userId}:${idempotencyKey}`));
      if (prior) return { order: prior, ride: this.rides.get(userId, prior.rideId) };
    }
    const q = this.quote(input);
    const user = this.peya.getUser(userId);
    const id = `ord_${String(++this.seq).padStart(5, '0')}`;
    const goods = this.peya.collect({
      kind: 'shop_order',
      userId,
      account: input.shopId,
      to: { id: input.shopId, name: q.outlet.shopName },
      amount: q.goodsTotal,
      method: input.method,
      reference: `ORDER-${id.slice(4)}`,
    });
    let ride: RideView;
    try {
      ride = this.rides.request(userId, {
        pickup: { name: `${q.outlet.shopName}, ${q.outlet.name}`, lat: q.outlet.lat, lng: q.outlet.lng },
        dropoff: input.home,
        rideClass: input.rideClass,
        method: input.method,
        parcel: { size: q.parcelSize, description: q.lines.map((l) => `${l.qty} x ${l.name}`).join(', ').slice(0, 120), receiverName: user.name, receiverPhone: user.phone },
      });
    } catch (e) {
      this.refundGoods(input.shopId, q.outlet.shopName, userId, user.name, q.goodsTotal, id);
      throw e;
    }
    const order: Order = { id, userId, shopId: input.shopId, shopName: q.outlet.shopName, lines: q.lines, goodsTotal: q.goodsTotal, home: input.home, rideId: ride.id, goodsTxnId: goods.id, createdAt: this.now().toISOString() };
    this.orders.push(order);
    if (ride.status === 'no_driver' && !order.refundTxnId) order.refundTxnId = this.refundGoods(input.shopId, q.outlet.shopName, userId, user.name, q.goodsTotal, id).id;
    if (idempotencyKey) this.idem.set(`${userId}:${idempotencyKey}`, id);
    return { order, ride };
  }

  list(userId: string): Array<Order & { ride: RideView }> {
    return this.orders.filter((o) => o.userId === userId).slice(-20).reverse().map((o) => ({ ...o, ride: this.rides.get(userId, o.rideId) }));
  }

  private refundGoods(shopId: string, shopName: string, userId: string, userName: string, amount: number, orderId: string): Txn {
    return this.peya.transfer({
      kind: 'shop_refund',
      fromAccount: shopId,
      from: { id: shopId, name: shopName },
      toAccount: userId,
      to: { id: userId, name: userName },
      amount,
      reference: `ORDER-${orderId.slice(4)}`,
      idempotencyKey: `refund-${orderId}`,
    });
  }
}

function dist(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  return haversineKm(a.lat, a.lng, b.lat, b.lng);
}
