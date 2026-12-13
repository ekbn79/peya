import { useEffect, useState } from 'react';
import {
  CATEGORY_LABEL,
  DISTRICTS,
  formatMoney,
  toMinor,
  type AuthorView,
  type BonusSummary,
  type PostCategory,
  type PostView,
  type SocialMe,
  type StoryGroup,
  type WalletView,
} from '@peya/core';
import { client, newKey } from './api';
import { compress } from './Motoring';
import { Photo, SCENE_NAMES } from './scenes';
import { social, type FeedTab } from './socialApi';
import { Icon, useLoad } from './ui';

/**
 * Every word people see in Ticheze Malawi, in one place, so a Chichewa (or
 * other) translation can replace this object without touching the screens.
 */
export const T = {
  brand: 'Ticheze Malawi',
  tagline: 'Share Malawi, earn for local content.',
  back: '‹ Back',
  joinTitle: 'Join Ticheze Malawi',
  joinWho: 'Only Malawian accounts can join. Your MobiPeya wallet number must be a +265 Airtel or TNM number, and every handle ends in .mw.',
  joinBusiness: 'Businesses get pages too, once they confirm an email on a .mw domain (for example info@yourshop.co.mw).',
  joinBonus: 'Posts about your district, farming, market prices and jobs earn a bonus paid into your MobiPeya wallet when the community engages with them.',
  notEligible: 'Ticheze Malawi is only for Malawian numbers (+265). This wallet cannot join.',
  handle: 'Handle',
  district: 'District',
  bio: 'About you (optional)',
  join: 'Join',
  joining: 'Joining…',
  tabs: { feed: 'Feed', pulse: 'Pulse', bonus: 'Bonus', me: 'Me' },
  feedTabs: { for_you: 'For you', following: 'Following', district: 'My district' } as Record<FeedTab, string>,
  compose: "What's happening in your district?",
  yourStory: 'Your story',
  newPost: 'New post',
  newStory: 'New story',
  postAs: 'Post as',
  topic: 'Topic',
  text: 'Write something',
  addPhoto: 'Add photo',
  samplePhoto: 'Sample picture',
  priceItem: 'Item (e.g. maize)',
  priceUnit: 'Unit (e.g. kg)',
  priceAmount: 'Price (MWK)',
  post: 'Post',
  posting: 'Posting…',
  share: 'Share story',
  caption: 'Caption (optional)',
  like: 'Like',
  comment: 'Comment',
  report: 'Report',
  reported: 'Reported',
  writeComment: 'Write a comment',
  send: 'Send',
  held: 'Held for review after community reports. Only you can see it.',
  simulate: 'Demo: let the community react',
  earned: (pts: number) => `Earned ${pts} pts`,
  confirmed: (a: number, b: number) => `${a} of ${b} community confirmations`,
  follow: 'Follow',
  following: 'Following',
  followers: 'followers',
  posts: 'Posts',
  noPosts: 'No posts yet.',
  pulseTitle: 'Malawi pulse',
  pulseIntro: 'What people across Malawi are posting about, for communities, government and companies. Built from Ticheze posts.',
  pulsePosts: 'Posts, last 30 days',
  pulseCreators: 'Creators',
  pulseDistricts: 'Most active districts',
  pulseTopics: 'Topics',
  pulseTags: 'Trending tags',
  pulsePrices: 'Market prices people reported',
  median: 'median',
  reports: 'reports',
  bonusTitle: 'Your local content bonus',
  available: 'Ready to claim',
  today: 'Today',
  thisMonth: 'This month',
  claim: 'Claim to wallet',
  claiming: 'Claiming…',
  claimMin: (n: number) => `You can claim from ${n} points.`,
  claimed: (amt: string) => `MWK ${amt} paid into your MobiPeya wallet.`,
  howEarn: 'How you earn',
  fairPlay: 'Fair play rules',
  recent: 'Recent points',
  pool: 'Bonus pool left this month',
  pages: 'Business pages',
  newPage: 'Start a business page',
  pageName: 'Business name',
  pageCategory: 'Type of business',
  pageEmail: 'Business email on a .mw domain',
  create: 'Create page',
  confirmCode: '6-digit code from the email',
  confirm: 'Confirm',
  demoCode: (c: string) => `Demo: the code is ${c}. A live service emails it.`,
  pending: 'Waiting for email code',
  verified: 'Verified',
  concept: 'Concept with sample data. Bonus values, caps and the sponsor pool are illustrative.',
  ago: (mins: number) => (mins < 1 ? 'now' : mins < 60 ? `${mins}m` : mins < 1440 ? `${Math.floor(mins / 60)}h` : `${Math.floor(mins / 1440)}d`),
};

type Tab = 'feed' | 'pulse' | 'bonus' | 'me';
type Overlay =
  | { o: 'none' }
  | { o: 'compose'; story?: boolean }
  | { o: 'story'; group: number; index: number }
  | { o: 'profile'; handle: string };

/** Ticheze Malawi: a social space for Malawian accounts, inside MobiPeya. */
export function Social({ wallet, onBack, onPaid }: { wallet: WalletView; onBack: () => void; onPaid: () => void }) {
  const [tick, setTick] = useState(0);
  const me = useLoad(() => social.me(), [tick, wallet.user.id]);
  const [tab, setTab] = useState<Tab>('feed');
  const [overlay, setOverlay] = useState<Overlay>({ o: 'none' });
  const refresh = () => setTick((t) => t + 1);

  if (me.error) return <div className="screen"><button className="back" onClick={onBack}>{T.back}</button><p className="error">{me.error}</p></div>;
  if (!me.data) return <div className="screen"><p className="muted">…</p></div>;
  const m = me.data;
  if (!m.profile) return <Join me={m} onBack={onBack} onDone={refresh} />;

  const total = m.bonus.reduce((a, b) => a + b.available, 0);
  return (
    <div className="screen" style={{ gap: 14 }}>
      <div className="between">
        <button className="back" onClick={onBack}>{T.back}</button>
        <button className="chip" onClick={() => setTab('bonus')}><Icon name="spark" size={14} color="var(--amber)" />{total} pts</button>
      </div>
      <Brand />
      <div className="seg" role="tablist">
        {(Object.keys(T.tabs) as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`chip ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>{T.tabs[t]}</button>
        ))}
      </div>
      {tab === 'feed' && <Feed me={m} tick={tick} onChange={refresh} open={setOverlay} />}
      {tab === 'pulse' && <PulseView />}
      {tab === 'bonus' && <Bonus me={m} onClaimed={() => { refresh(); onPaid(); }} />}
      {tab === 'me' && <MeView me={m} onChange={refresh} open={setOverlay} />}

      {overlay.o === 'compose' && <Composer me={m} story={overlay.story} onClose={() => setOverlay({ o: 'none' })} onDone={() => { setOverlay({ o: 'none' }); setTab('feed'); refresh(); }} />}
      {overlay.o === 'profile' && <ProfileSheet handle={overlay.handle} onClose={() => setOverlay({ o: 'none' })} onChange={refresh} />}
    </div>
  );
}

function Brand() {
  return (
    <div className="row">
      <span className="tcz-logo" aria-hidden="true">t</span>
      <div className="stack" style={{ gap: 0 }}>
        <h1 style={{ fontSize: 22 }}>{T.brand}</h1>
        <span className="muted small">{T.tagline}</span>
      </div>
    </div>
  );
}

function Join({ me, onBack, onDone }: { me: SocialMe; onBack: () => void; onDone: () => void }) {
  const [handle, setHandle] = useState(me.suggestedHandle.replace(/\.mw$/, ''));
  const [district, setDistrict] = useState('Lilongwe');
  const [bio, setBio] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const join = async () => {
    setBusy(true);
    setError('');
    try {
      await social.join({ handle, district, bio });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="screen">
      <button className="back" onClick={onBack}>{T.back}</button>
      <Brand />
      <div className="card stack small" style={{ lineHeight: 1.5 }}>
        <span><b>.mw only.</b> {T.joinWho}</span>
        <span>{T.joinBusiness}</span>
        <span className="up">{T.joinBonus}</span>
      </div>
      {!me.eligible ? (
        <p className="error">{me.reason ?? T.notEligible}</p>
      ) : (
        <>
          <h2>{T.joinTitle}</h2>
          <label className="field">{T.handle}
            <span className="row" style={{ gap: 6 }}>
              <span className="muted">@</span>
              <input className="input" value={handle} onChange={(e) => setHandle(e.target.value)} autoCapitalize="none" />
              <span className="muted">.mw</span>
            </span>
          </label>
          <DistrictSelect value={district} onChange={setDistrict} />
          <label className="field">{T.bio}<input className="input" maxLength={160} value={bio} onChange={(e) => setBio(e.target.value)} /></label>
          {error && <div className="error" role="alert">{error}</div>}
          <button className="btn" disabled={busy || handle.length < 3} onClick={join}>{busy ? T.joining : T.join}</button>
        </>
      )}
    </div>
  );
}

function DistrictSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">{T.district}
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
      </select>
    </label>
  );
}

// ---------- feed ----------

function Feed({ me, tick, onChange, open }: { me: SocialMe; tick: number; onChange: () => void; open: (o: Overlay) => void }) {
  const [tab, setTab] = useState<FeedTab>('for_you');
  const [tag, setTag] = useState<string>();
  const [story, setStory] = useState<{ group: number; index: number }>();
  const stories = useLoad(() => social.stories(), [tick]);
  const feed = useLoad(() => social.feed({ tab, tag }), [tab, tag, tick]);
  const [posts, setPosts] = useState<PostView[]>([]);
  useEffect(() => setPosts(feed.data ?? []), [feed.data]);
  const replace = (p: PostView) => {
    setPosts((ps) => ps.map((x) => (x.id === p.id ? p : x)));
    if (p.mine) onChange();
  };
  const groups = stories.data ?? [];
  const mineFirst = groups[0] && groups[0].author.id === me.profile!.id;

  return (
    <>
      <div className="hscroll" aria-label="Stories" style={{ paddingBottom: 4 }}>
        <button className="story" onClick={() => open({ o: 'compose', story: true })}>
          <span className="story-ring add"><span className="story-face" style={avatarStyle(me.profile!.hue)}><Icon name="plus" size={20} /></span></span>
          <span className="small">{T.yourStory}</span>
        </button>
        {groups.map((g, i) => (
          <button key={g.author.id} className="story" onClick={() => setStory({ group: i, index: 0 })}>
            <span className={`story-ring ${g.stories.every((s) => s.seen) ? 'seen' : ''}`}><span className="story-face" style={avatarStyle(g.author.hue)}>{initials(g.author.name)}</span></span>
            <span className="small">{i === 0 && mineFirst ? T.yourStory : g.author.handle.replace(/\.mw$/, '')}</span>
          </button>
        ))}
      </div>

      <button className="composer" onClick={() => open({ o: 'compose' })}>
        <span className="avatar" style={avatarStyle(me.profile!.hue)}>{initials(me.profile!.name)}</span>
        <span className="muted">{T.compose}</span>
      </button>

      <div className="seg">
        {(Object.keys(T.feedTabs) as FeedTab[]).map((t) => (
          <button key={t} className={`chip ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>{T.feedTabs[t]}</button>
        ))}
        {tag && <button className="chip on" onClick={() => setTag(undefined)}>#{tag} ✕</button>}
      </div>

      {feed.error && <p className="error">{feed.error}</p>}
      {posts.map((p) => <PostCard key={p.id} post={p} onChange={replace} onTag={setTag} onProfile={(h) => open({ o: 'profile', handle: h })} />)}
      {feed.data && posts.length === 0 && <p className="muted">{T.noPosts}</p>}
      <p className="muted small">{T.concept}</p>

      {story && groups[story.group] && (
        <StoryViewer groups={groups} at={story} onMove={setStory} onClose={() => { setStory(undefined); stories.reload(); }} />
      )}
    </>
  );
}

function PostCard({ post, onChange, onTag, onProfile }: { post: PostView; onChange: (p: PostView) => void; onTag?: (t: string) => void; onProfile?: (handle: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const act = async (fn: () => Promise<PostView>) => {
    setError('');
    try {
      onChange(await fn());
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const send = () => act(async () => {
    const p = await social.comment(post.id, text);
    setText('');
    return p;
  });
  return (
    <article className="card stack post" style={{ gap: 10, padding: 0, overflow: 'hidden' }}>
      <div className="between" style={{ padding: '12px 14px 0' }}>
        <button className="row plain" onClick={() => onProfile?.(post.author.handle)}>
          <span className="avatar" style={avatarStyle(post.author.hue)}>{initials(post.author.name)}</span>
          <span className="stack" style={{ gap: 0, textAlign: 'left' }}>
            <strong className="row" style={{ gap: 4 }}>{post.author.name}<Badge a={post.author} /></strong>
            <span className="muted small">@{post.author.handle} · {post.district} · {T.ago(minutesSince(post.createdAt))}</span>
          </span>
        </button>
        <span className="pill">{CATEGORY_LABEL[post.category]}</span>
      </div>
      {post.status === 'held' && <div className="notice" style={{ margin: '0 14px' }}>{T.held}</div>}
      {post.text && <p style={{ margin: '0 14px', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>{withTags(post.text, onTag)}</p>}
      {post.price && (
        <div className="between price-row" style={{ margin: '0 14px' }}>
          <span className="small muted">{cap(post.price.item)}, per {post.price.unit}</span>
          <strong className="num">MWK {formatMoney(post.price.amount)}</strong>
        </div>
      )}
      {post.photos.length > 0 && (
        <div className={`photos n${Math.min(post.photos.length, 4)}`}>
          {post.photos.map((src, i) => <div key={i} className="photo"><Photo src={src} label={`Photo ${i + 1} by ${post.author.name}`} /></div>)}
        </div>
      )}
      <div className="row post-actions" style={{ padding: '0 8px' }}>
        <button className={`act ${post.likedByMe ? 'on' : ''}`} aria-pressed={post.likedByMe} onClick={() => act(() => social.like(post.id))}>
          <Icon name="heart" size={18} color={post.likedByMe ? 'var(--red)' : 'currentColor'} />{post.likeCount}<span className="sr">{T.like}</span>
        </button>
        <button className="act" onClick={() => setOpen(!open)}><Icon name="chat" size={18} />{post.commentCount}<span className="sr">{T.comment}</span></button>
        {!post.mine && (
          <button className="act" style={{ marginLeft: 'auto' }} disabled={post.reportedByMe} onClick={() => act(() => social.report(post.id))}>
            <Icon name="flag" size={16} />{post.reportedByMe ? T.reported : T.report}
          </button>
        )}
      </div>
      {post.earning && (
        <div className="earning" style={{ margin: '0 14px' }}>
          <div className="between small">
            <span className="up"><Icon name="spark" size={13} color="var(--amber)" /> {T.earned(post.earning.points)}</span>
            <span className="muted">{T.confirmed(post.earning.confirmed, post.earning.needed)}</span>
          </div>
          <div className="progress"><span style={{ width: `${(post.earning.confirmed / post.earning.needed) * 100}%` }} /></div>
          {post.earning.note && <span className="muted small">{post.earning.note}</span>}
          {client.mode === 'demo' && post.status === 'live' && post.earning.confirmed < post.earning.needed && (
            <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => act(() => social.simulate(post.id))}>{T.simulate}</button>
          )}
        </div>
      )}
      {(open || post.comments.length > 0) && (
        <div className="stack" style={{ padding: '0 14px', gap: 6 }}>
          {post.comments.map((c) => (
            <div key={c.id} className="small"><b>{c.author.handle}</b> <span className="soft">{c.text}</span></div>
          ))}
          {post.commentCount > post.comments.length && <span className="muted small">+{post.commentCount - post.comments.length} more</span>}
        </div>
      )}
      {open && (
        <div className="row" style={{ padding: '0 14px' }}>
          <input className="input" style={{ height: 40 }} placeholder={T.writeComment} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && text.trim() && send()} />
          <button className="chip on" disabled={!text.trim()} onClick={send}>{T.send}</button>
        </div>
      )}
      {error && <p className="error" style={{ margin: '0 14px' }}>{error}</p>}
      <div style={{ height: 4 }} />
    </article>
  );
}

function StoryViewer({ groups, at, onMove, onClose }: { groups: StoryGroup[]; at: { group: number; index: number }; onMove: (a: { group: number; index: number }) => void; onClose: () => void }) {
  const g = groups[at.group]!;
  const s = g.stories[at.index]!;
  useEffect(() => {
    social.viewStory(s.id).catch(() => undefined);
    const t = setTimeout(next, 5000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.id]);
  function next() {
    if (at.index + 1 < g.stories.length) onMove({ group: at.group, index: at.index + 1 });
    else if (at.group + 1 < groups.length) onMove({ group: at.group + 1, index: 0 });
    else onClose();
  }
  const prev = () => {
    if (at.index > 0) onMove({ group: at.group, index: at.index - 1 });
    else if (at.group > 0) onMove({ group: at.group - 1, index: 0 });
  };
  return (
    <div className="story-view" role="dialog" aria-label={`Story by ${g.author.name}`}>
      <div className="story-bars">{g.stories.map((x, i) => <span key={x.id} className={i < at.index ? 'done' : i === at.index ? 'now' : ''} />)}</div>
      <div className="between" style={{ padding: '8px 14px' }}>
        <span className="row"><span className="avatar" style={avatarStyle(g.author.hue)}>{initials(g.author.name)}</span><span className="stack" style={{ gap: 0 }}><strong>{g.author.name}</strong><span className="small muted">{T.ago(minutesSince(s.createdAt))}</span></span></span>
        <button className="chip" onClick={onClose}>✕</button>
      </div>
      <div className="story-photo">
        <Photo src={s.photo} label={s.caption || `Story by ${g.author.name}`} />
        <button className="tap left" aria-label="Previous" onClick={prev} />
        <button className="tap right" aria-label="Next" onClick={next} />
      </div>
      {s.caption && <p style={{ padding: '12px 16px', margin: 0 }}>{s.caption}</p>}
    </div>
  );
}

// ---------- composer ----------

function Composer({ me, story, onClose, onDone }: { me: SocialMe; story?: boolean; onClose: () => void; onDone: () => void }) {
  const [asStory, setAsStory] = useState(!!story);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [district, setDistrict] = useState<string>(me.profile!.district);
  const [category, setCategory] = useState<PostCategory>('everyday');
  const [as, setAs] = useState('');
  const [price, setPrice] = useState({ item: '', unit: '', amount: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [key] = useState(newKey);
  const pages = me.pages.filter((p) => p.verified);
  const max = asStory ? 1 : 4;

  const add = async (files: FileList | null) => {
    if (!files) return;
    setError('');
    try {
      const next = [...photos];
      for (const f of [...files].slice(0, max - photos.length)) next.push(await compress(f));
      setPhotos(next);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const sample = () => {
    const pick = SCENE_NAMES[(photos.length + text.length) % SCENE_NAMES.length]!;
    setPhotos(asStory ? [`scene:${pick}`] : [...photos, `scene:${pick}`].slice(0, max));
  };
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      if (asStory) await social.addStory(photos[0]!, text, as || undefined);
      else {
        const amount = minor(price.amount);
        await social.post({ text, photos, district, category, asPageId: as || undefined, price: category === 'prices' ? { item: price.item, unit: price.unit, amount: amount ?? 0 } : undefined }, key);
      }
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const ok = asStory ? photos.length === 1 : (text.trim() || photos.length) && (category !== 'prices' || (price.item && price.unit && minor(price.amount)));

  return (
    <div className="sheet" role="dialog" aria-label={asStory ? T.newStory : T.newPost}>
      <div className="sheet-body stack" style={{ gap: 12 }}>
        <div className="between">
          <div className="seg">
            <button className={`chip ${!asStory ? 'on' : ''}`} onClick={() => setAsStory(false)}>{T.newPost}</button>
            <button className={`chip ${asStory ? 'on' : ''}`} onClick={() => { setAsStory(true); setPhotos(photos.slice(0, 1)); }}>{T.newStory}</button>
          </div>
          <button className="chip" onClick={onClose}>✕</button>
        </div>
        {pages.length > 0 && (
          <label className="field">{T.postAs}
            <select className="input" value={as} onChange={(e) => setAs(e.target.value)}>
              <option value="">@{me.profile!.handle}</option>
              {pages.map((p) => <option key={p.id} value={p.id}>@{p.handle} ({p.name})</option>)}
            </select>
          </label>
        )}
        <textarea className="input" style={{ height: asStory ? 60 : 110, padding: 12, resize: 'none' }} placeholder={asStory ? T.caption : T.text} maxLength={asStory ? 140 : 2000} value={text} onChange={(e) => setText(e.target.value)} />
        {photos.length > 0 && (
          <div className="hscroll">
            {photos.map((p, i) => (
              <div key={i} className="thumb"><Photo src={p} label={`Photo ${i + 1}`} /><button className="chip" onClick={() => setPhotos(photos.filter((_, j) => j !== i))}>✕</button></div>
            ))}
          </div>
        )}
        <div className="row">
          <label className="chip" style={{ cursor: 'pointer' }}>
            <Icon name="plus" size={14} />{T.addPhoto}
            <input type="file" accept="image/*" multiple={!asStory} hidden onChange={(e) => add(e.target.files)} disabled={photos.length >= max} />
          </label>
          {client.mode === 'demo' && <button className="chip" disabled={photos.length >= max} onClick={sample}>{T.samplePhoto}</button>}
        </div>
        {!asStory && (
          <>
            <DistrictSelect value={district} onChange={setDistrict} />
            <span className="small muted">{T.topic}</span>
            <div className="seg">
              {(Object.keys(CATEGORY_LABEL) as PostCategory[]).map((c) => (
                <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>{CATEGORY_LABEL[c]}</button>
              ))}
            </div>
            {category === 'prices' && (
              <div className="row" style={{ alignItems: 'stretch' }}>
                <input className="input" placeholder={T.priceItem} value={price.item} onChange={(e) => setPrice({ ...price, item: e.target.value })} />
                <input className="input" style={{ maxWidth: 90 }} placeholder={T.priceUnit} value={price.unit} onChange={(e) => setPrice({ ...price, unit: e.target.value })} />
                <input className="input num" style={{ maxWidth: 110 }} inputMode="decimal" placeholder={T.priceAmount} value={price.amount} onChange={(e) => setPrice({ ...price, amount: e.target.value })} />
              </div>
            )}
          </>
        )}
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn" disabled={busy || !ok} onClick={submit}>{busy ? T.posting : asStory ? T.share : T.post}</button>
      </div>
    </div>
  );
}

// ---------- profile ----------

function ProfileSheet({ handle, onClose, onChange }: { handle: string; onClose: () => void; onChange: () => void }) {
  const [tick, setTick] = useState(0);
  const p = useLoad(() => social.profile(handle), [handle, tick]);
  const v = p.data;
  return (
    <div className="sheet" role="dialog" aria-label={`@${handle}`}>
      <div className="sheet-body stack" style={{ gap: 12 }}>
        <div className="between"><span /><button className="chip" onClick={onClose}>✕</button></div>
        {p.error && <p className="error">{p.error}</p>}
        {v && (
          <>
            <ProfileHead a={v.profile} bio={v.profile.bio} followers={v.followers} following={v.following} verifiedBy={v.profile.verifiedBy} />
            {!v.posts.some((x) => x.mine) && (
              <button className={`btn ${v.followedByMe ? 'quiet' : ''}`} onClick={async () => { await social.follow(v.profile.id); setTick((t) => t + 1); onChange(); }}>
                {v.followedByMe ? T.following : T.follow}
              </button>
            )}
            <h2>{T.posts}</h2>
            {v.posts.length === 0 && <p className="muted">{T.noPosts}</p>}
            {v.posts.map((x) => <PostCard key={x.id} post={x} onChange={() => setTick((t) => t + 1)} />)}
          </>
        )}
      </div>
    </div>
  );
}

function ProfileHead({ a, bio, followers, following, verifiedBy }: { a: AuthorView; bio: string; followers: number; following: number; verifiedBy: string }) {
  return (
    <div className="stack" style={{ alignItems: 'center', textAlign: 'center', gap: 6 }}>
      <span className="avatar" style={{ ...avatarStyle(a.hue), width: 72, height: 72, fontSize: 22 }}>{initials(a.name)}</span>
      <strong className="row" style={{ gap: 4, fontSize: 18 }}>{a.name}<Badge a={a} /></strong>
      <span className="muted small">@{a.handle} · {a.district}{a.businessCategory ? ` · ${a.businessCategory}` : ''}</span>
      {bio && <span className="small">{bio}</span>}
      <span className="small"><b>{followers}</b> <span className="muted">{T.followers}</span> · <b>{following}</b> <span className="muted">{T.following.toLowerCase()}</span></span>
      <span className="muted small">{a.verified ? `${T.verified}: ${verifiedBy}` : T.pending}</span>
    </div>
  );
}

function MeView({ me, onChange, open }: { me: SocialMe; onChange: () => void; open: (o: Overlay) => void }) {
  const p = me.profile!;
  const [form, setForm] = useState({ name: '', handle: '', district: p.district as string, category: '', email: '' });
  const [creating, setCreating] = useState(false);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [entered, setEntered] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const create = async () => {
    setError('');
    try {
      const r = await social.createPage(form);
      if (r.demoCode) setCodes({ ...codes, [r.page.id]: r.demoCode });
      setCreating(false);
      setForm({ ...form, name: '', handle: '', category: '', email: '' });
      onChange();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const confirm = async (id: string) => {
    setError('');
    try {
      await social.confirmPage(id, entered[id] ?? '');
      onChange();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <>
      <ProfileHead a={{ ...p, businessCategory: undefined }} bio={p.bio} followers={me.followers} following={me.following.length} verifiedBy={p.verifiedBy} />
      <button className="btn quiet" onClick={() => open({ o: 'profile', handle: p.handle })}>{T.posts}</button>
      <div className="between"><h2>{T.pages}</h2>{!creating && me.pages.length < 3 && <button className="link" onClick={() => setCreating(true)}>{T.newPage}</button>}</div>
      {me.pages.map((pg) => (
        <div key={pg.id} className="card stack" style={{ gap: 8 }}>
          <div className="between">
            <span className="row"><span className="avatar" style={avatarStyle(pg.hue)}>{initials(pg.name)}</span><span className="stack" style={{ gap: 0 }}><strong>{pg.name}</strong><span className="muted small">@{pg.handle}</span></span></span>
            <span className={`pill ${pg.verified ? '' : 'warn'}`}>{pg.verified ? T.verified : T.pending}</span>
          </div>
          {!pg.verified && (
            <>
              <div className="row">
                <input className="input num" inputMode="numeric" maxLength={6} placeholder={T.confirmCode} value={entered[pg.id] ?? ''} onChange={(e) => setEntered({ ...entered, [pg.id]: e.target.value })} />
                <button className="chip on" onClick={() => confirm(pg.id)}>{T.confirm}</button>
              </div>
              {codes[pg.id] && <span className="small muted">{T.demoCode(codes[pg.id]!)}</span>}
            </>
          )}
          {pg.verified && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => open({ o: 'profile', handle: pg.handle })}>{T.posts} ›</button>}
        </div>
      ))}
      {creating && (
        <div className="card stack" style={{ gap: 10 }}>
          <strong>{T.newPage}</strong>
          <label className="field">{T.pageName}<input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label className="field">{T.handle}
            <span className="row" style={{ gap: 6 }}><span className="muted">@</span><input className="input" autoCapitalize="none" value={form.handle} onChange={(e) => setForm({ ...form, handle: e.target.value })} /><span className="muted">.mw</span></span>
          </label>
          <label className="field">{T.pageCategory}<input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
          <DistrictSelect value={form.district} onChange={(d) => setForm({ ...form, district: d })} />
          <label className="field">{T.pageEmail}<input className="input" type="email" inputMode="email" placeholder="info@yourshop.co.mw" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <div className="row"><button className="btn" onClick={create}>{T.create}</button><button className="btn quiet" onClick={() => setCreating(false)}>✕</button></div>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

// ---------- bonus ----------

function Bonus({ me, onClaimed }: { me: SocialMe; onClaimed: () => void }) {
  const r = me.rules;
  const mwk = (pts: number) => formatMoney(pts * r.tambalaPerPoint);
  return (
    <>
      <h2>{T.bonusTitle}</h2>
      {me.bonus.map((b) => <BonusCard key={b.accountId} b={b} min={r.minClaimPoints} onClaimed={onClaimed} />)}
      <div className="card stack small" style={{ gap: 6, lineHeight: 1.5 }}>
        <strong>{T.howEarn}</strong>
        <span>• A post earns <b>{r.post} pts</b> (MWK {mwk(r.post)}) once <b>{r.confirmations}</b> different people like or comment on it. A photo adds {r.photo} pts.</span>
        <span>• Farming, market price and job posts add <b>{r.dataPost} pts</b>: they help the country and companies understand Malawi.</span>
        <span>• Each like from another member adds {r.like} pt, each real comment {r.comment} pts.</span>
        <span>• 1 point = MWK {mwk(1)}. Claim from {r.minClaimPoints} pts straight into your MobiPeya wallet.</span>
      </div>
      <div className="card stack small" style={{ gap: 6, lineHeight: 1.5 }}>
        <strong>{T.fairPlay}</strong>
        <span>• Your own likes, and likes on your own business page, never count.</span>
        <span>• Likes and comments count only from Malawian members who joined at least {r.engagerMinAgeHours} hours ago.</span>
        <span>• One person can add to your bonus at most {r.pairDailyLimit} times a day.</span>
        <span>• Up to {r.maxRewardedPostsPerDay} posts a day earn the post bonus. Copies of earlier posts earn nothing.</span>
        <span>• Daily cap {r.dailyCap.person} pts for people and {r.dailyCap.business} for businesses; monthly cap {r.monthlyCap.person} and {r.monthlyCap.business}.</span>
        <span>• Posts reported by {r.holdAfterReports} people are held for review and their unclaimed points are frozen.</span>
      </div>
      <div className="between small muted"><span>{T.pool}</span><span className="num">MWK {formatMoney(me.pool.remaining)}</span></div>
      <p className="muted small" style={{ margin: 0 }}>{me.pool.sponsor}. {T.concept}</p>
    </>
  );
}

function BonusCard({ b, min, onClaimed }: { b: BonusSummary; min: number; onClaimed: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [key, setKey] = useState(newKey);
  const claim = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await social.claim(b.accountId, key);
      setMsg(T.claimed(formatMoney(r.claim.amount)));
      setKey(newKey());
      onClaimed();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="hero" style={{ gap: 10 }}>
      <div className="between small" style={{ color: '#a9c9bf' }}><span>@{b.handle}</span><span>{T.available}</span></div>
      <div className="between">
        <div className="balance">{b.available} <span style={{ fontSize: 16 }}>pts</span></div>
        <span className="num" style={{ fontSize: 18 }}>MWK {formatMoney(b.availableAmount)}</span>
      </div>
      <Meter label={T.today} value={b.earnedToday} max={b.dailyCap} />
      <Meter label={T.thisMonth} value={b.earnedThisMonth} max={b.monthlyCap} />
      <button className="btn" disabled={busy || !b.canClaim} onClick={claim}>{busy ? T.claiming : T.claim}</button>
      {!b.canClaim && <span className="small muted">{T.claimMin(min)}</span>}
      {msg && <span className="small up" role="status">{msg}</span>}
      {error && <span className="error">{error}</span>}
      {b.events.length > 0 && (
        <details>
          <summary className="small">{T.recent}</summary>
          <div className="stack" style={{ gap: 4, marginTop: 8 }}>
            {b.events.slice(0, 12).map((e) => (
              <div key={e.id} className="between small"><span className={e.void ? 'muted' : ''} style={{ textDecoration: e.void ? 'line-through' : undefined }}>{e.reason}</span><span className="up num">+{e.points}</span></div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}

function Meter({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="between small"><span className="muted">{label}</span><span className="num">{value} / {max}</span></div>
      <div className="progress"><span style={{ width: `${Math.min(100, (value / max) * 100)}%` }} /></div>
    </div>
  );
}

// ---------- pulse ----------

function PulseView() {
  const p = useLoad(() => social.pulse(), []);
  if (p.error) return <p className="error">{p.error}</p>;
  const d = p.data;
  if (!d) return <p className="muted">…</p>;
  const maxD = Math.max(1, ...d.districts.map((x) => x.posts));
  const maxC = Math.max(1, ...d.categories.map((x) => x.posts));
  return (
    <>
      <h2>{T.pulseTitle}</h2>
      <p className="muted small" style={{ margin: 0 }}>{T.pulseIntro}</p>
      <div className="row" style={{ alignItems: 'stretch' }}>
        <div className="card stack" style={{ flex: 1, gap: 2 }}><span className="muted small">{T.pulsePosts}</span><span className="balance" style={{ fontSize: 28 }}>{d.posts}</span></div>
        <div className="card stack" style={{ flex: 1, gap: 2 }}><span className="muted small">{T.pulseCreators}</span><span className="balance" style={{ fontSize: 28 }}>{d.creators}</span></div>
      </div>
      <div className="card stack" style={{ gap: 8 }}>
        <strong>{T.pulseDistricts}</strong>
        {d.districts.map((x) => <Bar key={x.district} label={x.district} value={x.posts} max={maxD} />)}
      </div>
      <div className="card stack" style={{ gap: 8 }}>
        <strong>{T.pulseTopics}</strong>
        {d.categories.map((x) => <Bar key={x.category} label={CATEGORY_LABEL[x.category]} value={x.posts} max={maxC} />)}
      </div>
      {d.tags.length > 0 && (
        <div className="card stack" style={{ gap: 8 }}>
          <strong>{T.pulseTags}</strong>
          <div className="seg">{d.tags.map((t) => <span key={t.tag} className="chip">#{t.tag} · {t.posts}</span>)}</div>
        </div>
      )}
      {d.prices.length > 0 && (
        <div className="card stack" style={{ gap: 8 }}>
          <strong>{T.pulsePrices}</strong>
          {d.prices.map((x) => (
            <div key={`${x.item}${x.unit}${x.district}`} className="between small">
              <span>{cap(x.item)}, per {x.unit} · <span className="muted">{x.district}</span></span>
              <span className="num">MWK {formatMoney(x.median)} <span className="muted">{T.median}, {x.reports} {T.reports}</span></span>
            </div>
          ))}
        </div>
      )}
      <p className="muted small" style={{ margin: 0 }}>{d.note}</p>
    </>
  );
}

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="stack" style={{ gap: 4 }}>
      <div className="between small"><span>{label}</span><span className="num muted">{value}</span></div>
      <div className="progress"><span style={{ width: `${(value / max) * 100}%` }} /></div>
    </div>
  );
}

// ---------- home card and helpers ----------

export function SocialCard({ onOpen }: { onOpen: () => void }) {
  return (
    <button className="card between tcz-card" style={{ textAlign: 'left', width: '100%' }} onClick={onOpen}>
      <span className="row">
        <span className="tcz-logo small-logo" aria-hidden="true">t</span>
        <span className="stack" style={{ gap: 0 }}>
          <strong>{T.brand}</strong>
          <span className="muted small">{T.tagline}</span>
        </span>
      </span>
      <span className="up">›</span>
    </button>
  );
}

function Badge({ a }: { a: AuthorView }) {
  if (!a.verified) return null;
  return <span className={`mw-badge ${a.kind === 'business' ? 'biz' : ''}`} title={a.kind === 'business' ? 'Verified .mw business' : 'Verified Malawian number'}>.mw</span>;
}

function withTags(text: string, onTag?: (t: string) => void) {
  return text.split(/(#[\p{L}0-9_]{2,30})/u).map((part, i) =>
    part.startsWith('#') ? <button key={i} className="tag" onClick={() => onTag?.(part.slice(1).toLowerCase())}>{part}</button> : part,
  );
}

function avatarStyle(hue: number): React.CSSProperties {
  return { background: `hsl(${hue} 45% 22%)`, color: `hsl(${hue} 70% 72%)` };
}

function initials(name: string) {
  return name.replace(/\(.*\)/, '').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
}

function minutesSince(iso: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
}

function minor(text: string): number | undefined {
  try {
    const n = toMinor(text);
    return n > 0 ? n : undefined;
  } catch {
    return undefined;
  }
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
