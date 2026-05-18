import { Actor, User, Movie, Cinema, Screening, Seat, Order, Notification, Review, ReviewReply, MovieWatchStatus, MovieWatchStatusType, RecommendationFeedback, RecommendationFeedbackType } from '@/types';
import { loadAllData, saveAllData, hasPersistedData } from './dataStore';
import { decreaseBoxOffice, increaseBoxOffice, normalizeBoxOffice } from './boxOffice';
import { existsSync } from 'fs';
import { join } from 'path';

// 默认内置数据（首次启动会写入 MySQL，后续从 MySQL 读取）

type EditableUserField = 'username' | 'email' | 'phone' | 'avatarUrl';
type ScreeningWithEndTime = Screening & { endTime: Date };
type EditableMovieData = Partial<Omit<Movie, 'id' | 'createdAt' | 'updatedAt'>>;

const DEFAULT_ACTOR_AVATAR = 'origin.jpg';
const DEFAULT_POSTER = 'poster_1_1766653241303_originpost.webp';

const isUserDeactivated = (user: User | null | undefined): boolean =>
  user?.status === 'deactivated';

const anonymizeDeactivatedUser = (user: User, deactivatedAt = new Date()): void => {
  const stamp = deactivatedAt.getTime();
  user.account = `deactivated-${user.id}-${stamp}`;
  user.username = `已注销用户${user.id}`;
  user.email = `deactivated-${user.id}-${stamp}@deleted.local`;
  user.phone = '';
  user.password = `deactivated-${user.id}-${stamp}`;
  user.avatarUrl = DEFAULT_ACTOR_AVATAR;
  user.status = 'deactivated';
  user.deactivatedAt = deactivatedAt;
  user.updatedAt = deactivatedAt;
};

const normalizeActorName = (name: string): string => name.trim();
const toActorNameKey = (name: string): string => normalizeActorName(name).toLocaleLowerCase('zh-CN');
const normalizeMovieText = (value: unknown): string => {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (value === null || value === undefined) {
    return '';
  }

  return String(value).trim();
};

const normalizeMovieNumber = (value: unknown): number => {
  if (typeof value === 'string' && !value.trim()) {
    return 0;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const normalizeMovieStatus = (value: unknown): Movie['status'] =>
  value === 'coming_soon' ? 'coming_soon' : 'now_playing';

const normalizeMovieEditableData = (
  movieData: EditableMovieData,
  existingMovie?: Movie
): Omit<Movie, 'id' | 'createdAt' | 'updatedAt'> => ({
  title: normalizeMovieText(movieData.title ?? existingMovie?.title),
  description: normalizeMovieText(movieData.description ?? existingMovie?.description),
  actors: Array.isArray(movieData.actors) ? movieData.actors : existingMovie?.actors || [],
  director: normalizeMovieText(movieData.director ?? existingMovie?.director),
  duration: normalizeMovieNumber(movieData.duration ?? existingMovie?.duration),
  genre: normalizeMovieText(movieData.genre ?? existingMovie?.genre),
  releaseDate: normalizeMovieText(movieData.releaseDate ?? existingMovie?.releaseDate),
  posterUrl: normalizeMovieText(movieData.posterUrl ?? existingMovie?.posterUrl) || DEFAULT_POSTER,
  trailerUrl: normalizeMovieText(movieData.trailerUrl ?? existingMovie?.trailerUrl),
  rating: normalizeMovieNumber(movieData.rating ?? existingMovie?.rating),
  boxOffice: normalizeBoxOffice(movieData.boxOffice ?? existingMovie?.boxOffice),
  status: normalizeMovieStatus(movieData.status ?? existingMovie?.status),
});

const sanitizeMediaFileBase = (value: string): string =>
  value
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 120);

const resolveUploadedImage = (
  category: 'actors' | 'posters',
  sourceName: string
): string | null => {
  const baseName = sanitizeMediaFileBase(sourceName);
  if (!baseName) {
    return null;
  }

  const directory = join(process.cwd(), 'public', 'uploads', category);
  const tryExts = ['.jpg', '.jpeg', '.png', '.webp', '.svg'];

  for (const ext of tryExts) {
    const absolutePath = join(directory, `${baseName}${ext}`);
    if (existsSync(absolutePath)) {
      return `uploads/${category}/${baseName}${ext}`;
    }
  }

  return null;
};

const getNextNumericId = (items: Array<{ id: string }>): string => {
  const maxId =
    items.length > 0 ? Math.max(...items.map((item) => parseInt(item.id, 10) || 0)) : 0;
  return (maxId + 1).toString();
};

const buildActorsFromMovies = (movieList: Movie[]): Actor[] => {
  const actorById = new Map<string, Actor>();
  const actorIdByName = new Map<string, string>();

  for (const movie of movieList) {
    for (const movieActor of movie.actors || []) {
      const cleanedName = normalizeActorName(movieActor.name || '');
      if (!cleanedName) {
        continue;
      }

      const avatarUrl = movieActor.avatarUrl || DEFAULT_ACTOR_AVATAR;
      const bio = movieActor.bio?.trim() || undefined;
      const actorId = movieActor.id?.trim();
      const nameKey = toActorNameKey(cleanedName);

      if (actorId) {
        const existingById = actorById.get(actorId);
        if (!existingById) {
          actorById.set(actorId, { id: actorId, name: cleanedName, avatarUrl, bio });
        } else {
          existingById.name = cleanedName;
          existingById.avatarUrl = avatarUrl;
          existingById.bio = bio;
        }
        actorIdByName.set(nameKey, actorId);
        continue;
      }

      const existingId = actorIdByName.get(nameKey);
      if (existingId) {
        const existing = actorById.get(existingId);
        if (existing) {
          existing.avatarUrl = existing.avatarUrl || avatarUrl;
          existing.bio = existing.bio || bio;
        }
        continue;
      }

      const generatedId = getNextNumericId(Array.from(actorById.values()));
      actorById.set(generatedId, { id: generatedId, name: cleanedName, avatarUrl, bio });
      actorIdByName.set(nameKey, generatedId);
    }
  }

  return Array.from(actorById.values());
};

const syncMoviesWithActors = (movieList: Movie[], actorList: Actor[]): boolean => {
  let changed = false;
  const actorById = new Map(actorList.map((actor) => [actor.id, actor]));
  const actorByName = new Map(actorList.map((actor) => [toActorNameKey(actor.name), actor]));

  for (const movie of movieList) {
    const normalizedCast: Actor[] = [];
    const seen = new Set<string>();

    for (const castActor of movie.actors || []) {
      const fallbackName = normalizeActorName(castActor.name || '');
      if (!fallbackName) {
        changed = true;
        continue;
      }

      const byId = castActor.id ? actorById.get(castActor.id) : undefined;
      const byName = actorByName.get(toActorNameKey(fallbackName));
      const matched = byId || byName;

      if (!matched) {
        const generatedId = getNextNumericId(actorList);
        const created: Actor = {
          id: generatedId,
          name: fallbackName,
          avatarUrl: castActor.avatarUrl || DEFAULT_ACTOR_AVATAR,
          bio: castActor.bio?.trim() || undefined,
        };
        actorList.push(created);
        actorById.set(created.id, created);
        actorByName.set(toActorNameKey(created.name), created);
        if (!seen.has(created.id)) {
          normalizedCast.push(created);
          seen.add(created.id);
        }
        changed = true;
        continue;
      }

      const normalizedActor: Actor = {
        id: matched.id,
        name: matched.name,
        avatarUrl: matched.avatarUrl || DEFAULT_ACTOR_AVATAR,
        bio: matched.bio,
      };

      if (!seen.has(normalizedActor.id)) {
        normalizedCast.push(normalizedActor);
        seen.add(normalizedActor.id);
      }

      if (
        castActor.id !== normalizedActor.id ||
        castActor.name !== normalizedActor.name ||
        (castActor.avatarUrl || DEFAULT_ACTOR_AVATAR) !== normalizedActor.avatarUrl ||
        (castActor.bio || '') !== (normalizedActor.bio || '')
      ) {
        changed = true;
      }
    }

    if (normalizedCast.length !== (movie.actors || []).length) {
      changed = true;
    }

    movie.actors = normalizedCast;
  }

  return changed;
};

const findActorByName = (name: string): Actor | undefined => {
  const key = toActorNameKey(name);
  return actors.find((actor) => toActorNameKey(actor.name) === key);
};

const resolveMovieActors = (inputActors: Actor[] | undefined): Actor[] => {
  const normalizedActors: Actor[] = [];
  const seenIds = new Set<string>();

  for (const input of inputActors || []) {
    const cleanedName = normalizeActorName(input.name || '');
    if (!cleanedName) {
      continue;
    }

    let target = input.id ? actors.find((actor) => actor.id === input.id) : undefined;
    if (!target) {
      target = findActorByName(cleanedName);
    }

    if (!target) {
      const newActor: Actor = {
        id: getNextNumericId(actors),
        name: cleanedName,
        avatarUrl: input.avatarUrl || DEFAULT_ACTOR_AVATAR,
        bio: input.bio?.trim() || undefined,
      };
      actors.push(newActor);
      target = newActor;
    }

    if (!seenIds.has(target.id)) {
      normalizedActors.push({
        id: target.id,
        name: target.name,
        avatarUrl: target.avatarUrl || DEFAULT_ACTOR_AVATAR,
        bio: target.bio,
      });
      seenIds.add(target.id);
    }
  }

  return normalizedActors;
};

type DemoMovieSeed = {
  title: string;
  description: string;
  actorNames: string[];
  director: string;
  duration: number;
  genre: string;
  releaseDate: string;
  rating: number;
  boxOffice: number;
  status: Movie['status'];
};

const DEMO_TARGETS = {
  customerUsers: 28,
  totalMovies: 18,
  totalScreenings: 48,
  totalOrders: 180,
  totalReviews: 260,
  totalMovieWatchStatuses: 220,
  totalRecommendationFeedbacks: 90,
};

const EXTRA_MOVIE_SEEDS: DemoMovieSeed[] = [
  {
    title: '封神第一部：朝歌风云',
    description:
      '商王殷寿与狐妖妲己勾连，暴政渐起。西伯侯之子姬发在质子营中见证王朝失序，最终与姜子牙共同踏上拨乱反正的道路。影片融合神话叙事与战争场面，呈现人性抉择与家国命运。',
    actorNames: ['费翔', '李雪健', '黄渤', '于适', '陈牧驰'],
    director: '乌尔善',
    duration: 148,
    genre: '神话/战争/奇幻',
    releaseDate: '2023-07-20',
    rating: 7.8,
    boxOffice: 26300,
    status: 'now_playing',
  },
  {
    title: '孤注一掷',
    description:
      '程序员与模特在高薪诱惑下出境求职，却被卷入海外诈骗工厂。影片通过多线视角揭示电诈产业链、受害者心理与反诈博弈，节奏紧凑，具有强烈现实警示意义。',
    actorNames: ['张艺兴', '金晨', '王传君', '王大陆', '周也'],
    director: '申奥',
    duration: 130,
    genre: '犯罪/剧情',
    releaseDate: '2023-08-11',
    rating: 7.5,
    boxOffice: 38400,
    status: 'now_playing',
  },
  {
    title: '热辣滚烫',
    description:
      '宅家多年的杜乐莹在人生低谷中重新出发，通过拳击训练重建身体与意志。故事以女性成长为核心，强调“先爱自己再面对世界”，兼具喜剧质感与情绪共鸣。',
    actorNames: ['贾玲', '雷佳音', '张小斐', '杨紫', '沙溢'],
    director: '贾玲',
    duration: 129,
    genre: '喜剧/励志',
    releaseDate: '2024-02-10',
    rating: 7.3,
    boxOffice: 34600,
    status: 'now_playing',
  },
  {
    title: '抓娃娃',
    description:
      '一对富豪父母用“穷养实验”训练儿子成长，家庭关系在层层谎言中逐渐失控。影片以黑色喜剧方式讨论教育焦虑与亲子边界，在笑点之外留下现实反思。',
    actorNames: ['沈腾', '马丽', '史彭元', '萨日娜', '肖帛辰'],
    director: '闫非',
    duration: 124,
    genre: '喜剧/家庭',
    releaseDate: '2024-07-16',
    rating: 7.2,
    boxOffice: 32200,
    status: 'now_playing',
  },
  {
    title: '九龙城寨之围城',
    description:
      '上世纪香港，误入九龙城寨的青年在复杂势力中求生，逐步找回身份与归属。影片以高密度动作设计、强烈美术风格与江湖群像，重构港式类型片质感。',
    actorNames: ['古天乐', '洪金宝', '任贤齐', '林峯', '刘俊谦'],
    director: '郑保瑞',
    duration: 126,
    genre: '动作/犯罪',
    releaseDate: '2024-05-01',
    rating: 7.7,
    boxOffice: 6800,
    status: 'now_playing',
  },
  {
    title: '芭比',
    description:
      '生活在芭比乐园的芭比意外产生现实焦虑，踏上前往真实世界的旅程。影片用鲜明视觉与讽刺幽默讨论性别角色、社会期待与自我认同，兼具娱乐性与议题表达。',
    actorNames: ['玛格特·罗比', '瑞恩·高斯林', '亚美莉卡·费雷拉', '凯特·麦克金农'],
    director: '格蕾塔·葛韦格',
    duration: 114,
    genre: '喜剧/奇幻',
    releaseDate: '2023-07-21',
    rating: 8.1,
    boxOffice: 25300,
    status: 'now_playing',
  },
  {
    title: '头脑特工队2',
    description:
      '莱莉进入青春期后，情绪控制中心迎来“焦焦”等新成员，原有秩序被打破。影片以拟人化情绪系统描绘成长烦恼，延续系列的创意表达与温暖力量。',
    actorNames: ['艾米·波勒', '玛雅·霍克', '菲利丝·史密斯', '刘易斯·布莱克'],
    director: '凯尔西·曼',
    duration: 100,
    genre: '动画/冒险/喜剧',
    releaseDate: '2024-06-14',
    rating: 8.4,
    boxOffice: 9200,
    status: 'now_playing',
  },
  {
    title: '死侍与金刚狼',
    description:
      '死侍在多元宇宙混战中拉上金刚狼并肩作战。影片保持高强度动作与反英雄幽默，利用角色反差制造戏剧冲突，也推动漫威宇宙叙事进入新阶段。',
    actorNames: ['瑞安·雷诺兹', '休·杰克曼', '艾玛·科林', '马修·麦克费登'],
    director: '肖恩·利维',
    duration: 127,
    genre: '动作/科幻/喜剧',
    releaseDate: '2024-07-26',
    rating: 8.0,
    boxOffice: 7800,
    status: 'coming_soon',
  },
];

const ACTOR_BIO_LIBRARY: Record<string, string> = {
  刘德华: '中国香港演员、歌手，横跨影视与音乐领域数十年，代表作覆盖警匪、剧情、商业类型片，以敬业与稳定输出著称。',
  吴京: '中国内地演员、导演，擅长动作与军事题材创作，在高工业化制作与商业表达之间形成鲜明个人风格。',
  李雪健: '中国国家级表演艺术家，长期深耕现实主义人物塑造，台词节奏与细节控制能力极强，角色辨识度高。',
  沙溢: '中国内地演员，兼具喜剧节奏与生活化表演能力，能够在综艺感与角色真实感之间保持平衡。',
  宁理: '中国内地演员，以冷峻、克制的表演风格见长，擅长塑造复杂反派与边缘人物。',
  沈腾: '中国内地演员、编剧，喜剧创作能力突出，具有高识别度的节奏控制与人物反差塑造能力。',
  易烊千玺: '中国内地演员，近年来在现实题材与作者表达中持续突破，表演质感与角色跨度不断扩大。',
  张译: '中国内地演员，擅长朴素而精准的角色诠释，能够通过细微表情与动作建立人物可信度。',
  雷佳音: '中国内地演员，具备强烈生活气质与喜剧反差，兼顾商业片亲和力与剧情片表达深度。',
  岳云鹏: '中国内地演员、相声演员，台词节奏感强，善于以民间喜剧语感塑造亲民角色。',
  梁朝伟: '中国香港演员，国际知名度高，擅长以内敛表演塑造复杂心理人物，是华语电影标志性演员之一。',
  王一博: '中国内地演员，在动作与类型片中持续积累，具备较强的身体表达和角色执行力。',
  周迅: '中国内地演员，擅长情绪层次与女性角色塑造，具有强烈镜头感染力与角色代入感。',
  黄磊: '中国内地演员、导演，表演风格细腻，兼具创作与教学背景。',
  苏鑫: '中国内地配音与演员，声音辨识度高，擅长动画及奇幻作品的情绪表达。',
  王亭文: '中国内地年轻演员，表演自然，适配成长题材与情绪型角色。',
  滕奎兴: '中国内地演员，擅长配合群像叙事，角色完成度稳定。',
  张伟: '中国内地配音演员，长期参与动画电影配音工作，角色表现亲和。',
  张秉君: '中国内地配音演员，代表性动画角色丰富，声音塑造能力强。',
  谭笑: '中国内地配音演员，擅长儿童向与家庭向作品的风格化表达。',
  萨姆·沃辛顿: '澳大利亚演员，以科幻与动作题材见长，擅长塑造坚韧型主角。',
  佐伊·索尔达娜: '美国演员，参与多部全球级科幻IP，动作表现与角色气场兼具。',
  西格妮·韦弗: '美国演员，科幻电影代表人物之一，角色塑造具有权威感与层次感。',
  凯特·温斯莱特: '英国演员，表演细节扎实，兼具商业片与作者电影的适配能力。',
  屈楚萧: '中国内地演员，在青年群像与科幻题材中表现突出，角色可塑性较高。',
  李光洁: '中国内地演员，擅长成熟理性角色，在群像叙事中稳定输出。',
  赵今麦: '中国内地演员，年轻演员中综合素质突出，具备自然的情绪表达能力。',
  基里安·墨菲: '爱尔兰演员，擅长高压心理角色塑造，台词与神态控制精确。',
  艾米莉·布朗特: '英国演员，兼顾动作与剧情表演，角色完成度高。',
  '马特·达蒙': '美国演员，职业类型覆盖广，擅长塑造理性与冲突并存的人物。',
  '小罗伯特·唐尼': '美国演员，角色魅力强，节奏掌控能力突出，兼具商业号召力与表演层次。',
  '提莫西·查拉梅': '美国演员，青年演员代表人物之一，擅长内敛与爆发并存的角色表达。',
  赞达亚: '美国演员，角色适配范围广，兼具青春气质与成熟表达。',
  '奥斯汀·巴特勒': '美国演员，擅长强烈风格化角色，形体与声音塑造能力突出。',
  '弗洛伦丝·皮尤': '英国演员，情绪表达直接有力，角色控制能力扎实。',
  '沙梅克·摩尔': '美国演员，动画配音表现活跃，声音表演层次感强。',
  '海莉·斯坦菲尔德': '美国演员、歌手，兼具影视与配音经验，角色辨识度高。',
  '布莱恩·泰里·亨利': '美国演员，擅长多类型角色切换，台词与气质兼备。',
  '奥斯卡·伊萨克': '美国演员，擅长塑造复杂人物，在商业与艺术表达间保持稳定表现。',
  费翔: '华语流行文化代表艺人之一，兼具舞台与银幕表现力，角色气场鲜明。',
  黄渤: '中国内地演员、导演，兼具喜剧天赋与现实题材驾驭能力，角色完成度高。',
  于适: '中国内地演员，动作与古装类型表现突出，具备较强的身体控制能力。',
  陈牧驰: '中国内地演员，适配历史与动作题材，在群像戏中辨识度高。',
  张艺兴: '中国内地演员、歌手，在现实题材中持续尝试不同角色类型。',
  金晨: '中国内地演员，形体表现力突出，擅长都市与悬疑题材。',
  王传君: '中国内地演员，角色反差能力强，擅长复杂性格人物塑造。',
  王大陆: '中国台湾演员，商业类型片经验丰富，银幕亲和力较高。',
  周也: '中国内地演员，青年演员中气质鲜明，成长潜力突出。',
  贾玲: '中国内地导演、演员，以真诚直接的叙事风格和情绪表达建立观众共鸣。',
  张小斐: '中国内地演员，情绪表达细腻，擅长日常化角色的层次塑造。',
  杨紫: '中国内地演员，长期活跃于影视剧领域，角色适配范围广。',
  马丽: '中国内地演员，喜剧节奏与人物完成度兼具，是华语喜剧核心演员之一。',
  史彭元: '中国内地青年演员，具备较强角色投入能力与成长型表现力。',
  萨日娜: '中国内地演员，擅长母亲与家庭角色，人物可信度高。',
  肖帛辰: '中国内地青年演员，适配青春与家庭题材角色。',
  古天乐: '中国香港演员，类型片经验丰富，在动作、警匪与群像叙事中稳定输出。',
  洪金宝: '中国香港演员、导演、动作指导，华语动作电影代表人物之一。',
  任贤齐: '中国台湾演员、歌手，银幕形象多样，兼具亲和力与反差潜力。',
  林峯: '中国香港演员，动作与都市题材经验丰富，角色执行力强。',
  刘俊谦: '中国香港演员，新生代中表现突出，具备较强角色可塑性。',
  '玛格特·罗比': '澳大利亚演员、制片人，兼具商业影响力与角色塑造能力。',
  '瑞恩·高斯林': '加拿大演员，擅长内敛式表演与风格化喜剧角色切换。',
  '亚美莉卡·费雷拉': '美国演员，擅长现实题材女性角色塑造，情绪表达自然。',
  '凯特·麦克金农': '美国演员，以喜剧创作见长，角色风格鲜明。',
  '艾米·波勒': '美国演员、配音演员，喜剧节奏与声音表现力突出。',
  '玛雅·霍克': '美国演员，新生代代表演员之一，角色气质辨识度高。',
  '菲利丝·史密斯': '美国演员、配音演员，擅长温暖型角色表达。',
  '刘易斯·布莱克': '美国演员、喜剧人，声音角色塑造风格鲜明。',
  '瑞安·雷诺兹': '加拿大演员，反英雄喜剧风格代表人物，台词节奏与角色魅力突出。',
  '休·杰克曼': '澳大利亚演员，动作与音乐剧领域均有代表作，角色执行力强。',
  '艾玛·科林': '英国演员，擅长心理复杂角色塑造，表演张力突出。',
  '马修·麦克费登': '英国演员，擅长冷静克制型角色，人物细节处理细腻。',
};

const users: User[] = [
  {
    id: '1',
    account: 'admin',
    username: 'admin',
    email: 'admin@example.com',
    password: 'admin123',
    role: 'admin',
    status: 'active',
    phone: '13800138001',
    balance: 10000,
    avatarUrl: 'origin.jpg',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '2',
    account: 'customer1',
    username: 'customer1',
    email: 'customer@example.com',
    password: '123456',
    role: 'customer',
    status: 'active',
    phone: '13800138002',
    balance: 500,
    avatarUrl: 'origin.jpg',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '3',
    account: 'cinema1',
    username: 'cinema1',
    email: 'cinema@example.com',
    password: '123456',
    role: 'cinema',
    status: 'active',
    phone: '13800138003',
    balance: 50000,
    avatarUrl: 'origin.jpg',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

const movies: Movie[] = [
  {
    id: '1',
    title: '流浪地球2',
    description: '太阳即将毁灭，人类在地球表面建造出巨大的推进器，寻找新的家园。然而宇宙之路危机四伏，为了拯救地球，流浪地球时代的年轻人再次挺身而出...',
    actors: [
      { id: '1', name: '刘德华', avatarUrl: 'origin.jpg' },
      { id: '2', name: '吴京', avatarUrl: 'origin.jpg' },
      { id: '3', name: '李雪健', avatarUrl: 'origin.jpg' },
      { id: '4', name: '沙溢', avatarUrl: 'origin.jpg' },
      { id: '5', name: '宁理', avatarUrl: 'origin.jpg' }
    ],
    director: '郭帆',
    duration: 173,
    genre: '科幻/冒险',
    releaseDate: '2023-01-22',
    posterUrl: 'poster_1_1766653241303_originpost.webp',
    trailerUrl: '',
    rating: 8.3,
    boxOffice: 40300,
    status: 'now_playing',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '2',
    title: '满江红',
    description: '南宋绍兴年间，岳飞死后四年，秦桧率兵与金国会谈。会谈前夜，金国使者死在宰相驻地，所携密信也不翼而飞...',
    actors: [
      { id: '6', name: '沈腾', avatarUrl: 'origin.jpg' },
      { id: '7', name: '易烊千玺', avatarUrl: 'origin.jpg' },
      { id: '8', name: '张译', avatarUrl: 'origin.jpg' },
      { id: '9', name: '雷佳音', avatarUrl: 'origin.jpg' },
      { id: '10', name: '岳云鹏', avatarUrl: 'origin.jpg' }
    ],
    director: '张艺谋',
    duration: 159,
    genre: '喜剧/悬疑',
    releaseDate: '2023-01-22',
    posterUrl: 'poster_1_1766653241303_originpost.webp',
    trailerUrl: '',
    rating: 7.9,
    boxOffice: 45400,
    status: 'now_playing',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '3',
    title: '无名',
    description: '1941年12月7日，太平洋战争爆发。1944年，日本已经穷途末路。故事发生在1938-1945年的上海...',
    actors: [
      { id: '11', name: '梁朝伟', avatarUrl: 'origin.jpg' },
      { id: '12', name: '王一博', avatarUrl: 'origin.jpg' },
      { id: '13', name: '周迅', avatarUrl: 'origin.jpg' },
      { id: '14', name: '黄磊', avatarUrl: 'origin.jpg' }
    ],
    director: '程耳',
    duration: 128,
    genre: '剧情/历史',
    releaseDate: '2023-01-22',
    posterUrl: 'poster_1_1766653241303_originpost.webp',
    trailerUrl: '',
    rating: 6.8,
    boxOffice: 9300,
    status: 'now_playing',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '4',
    title: '深海',
    description: '一位少女在神秘深海世界中追寻探索，邂逅了一段独特的生命旅程的故事。影片构建了一个不同于以往的神秘海底世界...',
    actors: [
      { id: '15', name: '苏鑫', avatarUrl: 'origin.jpg' },
      { id: '16', name: '王亭文', avatarUrl: 'origin.jpg' },
      { id: '17', name: '滕奎兴', avatarUrl: 'origin.jpg' }
    ],
    director: '田晓鹏',
    duration: 112,
    genre: '动画/奇幻',
    releaseDate: '2023-01-22',
    posterUrl: 'poster_1_1766653241303_originpost.webp',
    trailerUrl: '',
    rating: 7.4,
    boxOffice: 9200,
    status: 'now_playing',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '5',
    title: '熊出没·伴我熊芯',
    description: '当神秘的机器人从天而降，熊大熊二和光头强意外发现这个机器人竟然与熊大的妈妈有着千丝万缕的联系...',
    actors: [
      { id: '18', name: '张伟', avatarUrl: 'origin.jpg' },
      { id: '19', name: '张秉君', avatarUrl: 'origin.jpg' },
      { id: '20', name: '谭笑', avatarUrl: 'origin.jpg' }
    ],
    director: '林永长',
    duration: 95,
    genre: '动画/喜剧',
    releaseDate: '2023-01-22',
    posterUrl: 'poster_1_1766653241303_originpost.webp',
    trailerUrl: '',
    rating: 6.5,
    boxOffice: 14800,
    status: 'now_playing',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '6',
    title: '阿凡达：水之道',
    description: '杰克·萨利与奈蒂莉组建了家庭，他们的孩子也逐渐成长。为了保护家人，他们不得不离开家园，探索潘多拉的不同区域，寻求水部落部族的庇护。',
    actors: [
      { id: '21', name: '萨姆·沃辛顿', avatarUrl: 'origin.jpg' },
      { id: '22', name: '佐伊·索尔达娜', avatarUrl: 'origin.jpg' },
      { id: '23', name: '西格妮·韦弗', avatarUrl: 'origin.jpg' },
      { id: '24', name: '凯特·温斯莱特', avatarUrl: 'origin.jpg' }
    ],
    director: '詹姆斯·卡梅隆',
    duration: 192,
    genre: '科幻/动作',
    releaseDate: '2022-12-16',
    posterUrl: 'poster_1_1766653241303_originpost.webp',
    trailerUrl: '',
    rating: 8.5,
    boxOffice: 160000,
    status: 'now_playing',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '7',
    title: '流浪地球',
    description: '太阳即将毁灭，人类在地球表面建造出巨大的推进器，寻找新的家园。然而宇宙之路危机四伏，为了拯救地球，为了人类能在漫长的2500年后抵达新的家园，流浪地球时代的年轻人挺身而出。',
    actors: [
      { id: '25', name: '屈楚萧', avatarUrl: 'origin.jpg' },
      { id: '26', name: '吴京', avatarUrl: 'origin.jpg' },
      { id: '27', name: '李光洁', avatarUrl: 'origin.jpg' },
      { id: '28', name: '赵今麦', avatarUrl: 'origin.jpg' }
    ],
    director: '郭帆',
    duration: 125,
    genre: '科幻/冒险',
    releaseDate: '2019-02-05',
    posterUrl: 'poster_1_1766653241303_originpost.webp',
    trailerUrl: '',
    rating: 7.9,
    boxOffice: 468600,
    status: 'now_playing',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '8',
    title: '奥本海默',
    description: '聚焦美国"原子弹之父"罗伯特·奥本海默主导制造出世界上第一颗原子弹的故事。影片展现了奥本海默在二战期间的复杂心境和道德挣扎。',
    actors: [
      { id: '29', name: '基里安·墨菲', avatarUrl: 'origin.jpg' },
      { id: '30', name: '艾米莉·布朗特', avatarUrl: 'origin.jpg' },
      { id: '31', name: '马特·达蒙', avatarUrl: 'origin.jpg' },
      { id: '32', name: '小罗伯特·唐尼', avatarUrl: 'origin.jpg' }
    ],
    director: '克里斯托弗·诺兰',
    duration: 180,
    genre: '剧情/传记/历史',
    releaseDate: '2023-07-21',
    posterUrl: 'poster_1_1766653241303_originpost.webp',
    trailerUrl: '',
    rating: 8.8,
    boxOffice: 29500,
    status: 'now_playing',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '9',
    title: '沙丘2',
    description: '保罗·厄崔迪与契妮和弗雷曼人联合，踏上对摧毁其家族的阴谋者的复仇之路。面临一生挚爱与已知宇宙命运之间的抉择，他努力阻止只有他能预见的可怕未来。',
    actors: [
      { id: '33', name: '提莫西·查拉梅', avatarUrl: 'origin.jpg' },
      { id: '34', name: '赞达亚', avatarUrl: 'origin.jpg' },
      { id: '35', name: '奥斯汀·巴特勒', avatarUrl: 'origin.jpg' },
      { id: '36', name: '弗洛伦丝·皮尤', avatarUrl: 'origin.jpg' }
    ],
    director: '丹尼斯·维伦纽瓦',
    duration: 166,
    genre: '科幻/冒险/剧情',
    releaseDate: '2024-03-08',
    posterUrl: 'poster_1_1766653241303_originpost.webp',
    trailerUrl: '',
    rating: 8.7,
    boxOffice: 1000,
    status: 'coming_soon',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '10',
    title: '蜘蛛侠：纵横宇宙',
    description: '迈尔斯·莫拉莱斯回归，与蜘蛛格温重聚。布鲁克林全职友好邻居蜘蛛侠被 catapulted across the Multiverse，在那里他遇到了一支蜘蛛侠团队。',
    actors: [
      { id: '37', name: '沙梅克·摩尔', avatarUrl: 'origin.jpg' },
      { id: '38', name: '海莉·斯坦菲尔德', avatarUrl: 'origin.jpg' },
      { id: '39', name: '布莱恩·泰里·亨利', avatarUrl: 'origin.jpg' },
      { id: '40', name: '奥斯卡·伊萨克', avatarUrl: 'origin.jpg' }
    ],
    director: '华金·多斯·桑托斯',
    duration: 140,
    genre: '动画/动作/科幻',
    releaseDate: '2023-06-02',
    posterUrl: 'poster_1_1766653241303_originpost.webp',
    trailerUrl: '',
    rating: 8.9,
    boxOffice: 39400,
    status: 'now_playing',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

const actors: Actor[] = buildActorsFromMovies(movies);

const cinemas: Cinema[] = [
  {
    id: '1',
    userId: '3',
    name: '万达影城',
    address: '北京市朝阳区建国路88号',
    phone: '010-12345678',
    description: '五星级豪华影院，配备IMAX厅',
    totalScreens: 8,
    verificationStatus: 'approved',
    avatarUrl: 'poster_1_1766653241303_originpost.webp',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '2',
    userId: '3',
    name: '大地影院',
    address: '北京市海淀区中关村大街1号',
    phone: '010-87654321',
    description: '现代化数字影院，观影体验一流',
    totalScreens: 6,
    verificationStatus: 'approved',
    avatarUrl: 'poster_1_1766653241303_originpost.webp',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

const screenings: Screening[] = [
  {
    id: '1',
    movieId: '1',
    cinemaId: '1',
    screenNumber: 1,
    startTime: new Date('2024-12-21T14:00:00'),
    price: 68,
    availableSeats: 80,
    totalSeats: 80,
    status: 'scheduled',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '2',
    movieId: '1',
    cinemaId: '1',
    screenNumber: 2,
    startTime: new Date('2024-12-21T20:00:00'),
    price: 88,
    availableSeats: 75,
    totalSeats: 80,
    status: 'scheduled',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: '3',
    movieId: '2',
    cinemaId: '2',
    screenNumber: 1,
    startTime: new Date('2024-12-21T15:30:00'),
    price: 55,
    availableSeats: 60,
    totalSeats: 60,
    status: 'scheduled',
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

const seats: Seat[] = [];
if (seats.length === 0) {
  // 为每个影院生成默认座位
  for (const cinema of cinemas) {
    for (let screen = 1; screen <= cinema.totalScreens; screen++) {
      for (let row = 1; row <= 8; row++) {
        for (let seat = 1; seat <= 10; seat++) {
          seats.push({
            id: `${cinema.id}-${screen}-${String.fromCharCode(64 + row)}-${seat}`,
            cinemaId: cinema.id,
            screenNumber: screen,
            row: String.fromCharCode(64 + row),
            number: seat,
            type: row <= 2 ? 'vip' : 'regular',
            status: 'available',
          });
        }
      }
    }
  }
}

const orders: Order[] = [
  // 测试订单数据
  {
    id: 'order_1',
    userId: '2', // customer1
    screeningId: '1',
    seats: [
      { id: 'seat_1', cinemaId: '1', screenNumber: 1, row: 'A', number: 1, type: 'regular', status: 'occupied' },
      { id: 'seat_2', cinemaId: '1', screenNumber: 1, row: 'A', number: 2, type: 'regular', status: 'occupied' }
    ],
    totalPrice: 136,
    status: 'paid',
    paymentMethod: 'balance',
    createdAt: new Date('2025-01-01T10:00:00Z'),
    updatedAt: new Date('2025-01-01T10:00:00Z')
  },
  {
    id: 'order_2',
    userId: '2', // customer1
    screeningId: '2',
    seats: [
      { id: 'seat_3', cinemaId: '1', screenNumber: 2, row: 'B', number: 5, type: 'vip', status: 'occupied' }
    ],
    totalPrice: 88,
    status: 'ticket_collected',
    paymentMethod: 'balance',
    createdAt: new Date('2025-01-02T14:00:00Z'),
    updatedAt: new Date('2025-01-02T14:00:00Z')
  },
  {
    id: 'order_3',
    userId: '2', // customer1
    screeningId: '3',
    seats: [
      { id: 'seat_4', cinemaId: '2', screenNumber: 1, row: 'C', number: 3, type: 'regular', status: 'occupied' }
    ],
    totalPrice: 55,
    status: 'refunded',
    paymentMethod: 'balance',
    refundReason: 'customer_request',
    refundTime: new Date('2025-01-03T16:00:00Z'),
    refundFee: 5,
    refundFeeDescription: '放映前24小时内退票，收取10%手续费',
    createdAt: new Date('2025-01-01T16:00:00Z'),
    updatedAt: new Date('2025-01-03T16:00:00Z')
  }
];

const toNumericId = (id: string): number => {
  const parsed = parseInt(id, 10);
  return Number.isFinite(parsed) ? parsed : 0;
};

const toDraftActors = (names: string[]): Actor[] =>
  names.map((name) => ({
    id: '',
    name,
    avatarUrl: DEFAULT_ACTOR_AVATAR,
  }));

const buildFallbackActorBio = (actorName: string): string =>
  `${actorName}是活跃于当代商业与类型影视创作的一线演员，具备稳定的角色完成度与较强的银幕辨识度。其表演风格在人物情绪、台词节奏和形体细节上保持平衡，能够在群像叙事与主线角色中提供可靠支撑。`;

const ensureDemoMovies = (): boolean => {
  let changed = false;
  const existedTitles = new Set(movies.map((movie) => movie.title));

  for (const seed of EXTRA_MOVIE_SEEDS) {
    if (existedTitles.has(seed.title)) {
      continue;
    }

    const resolvedActors = resolveMovieActors(toDraftActors(seed.actorNames));
    const now = new Date();
    const newMovie: Movie = {
      id: getNextNumericId(movies),
      title: seed.title,
      description: seed.description,
      actors: resolvedActors,
      director: seed.director,
      duration: seed.duration,
      genre: seed.genre,
      releaseDate: seed.releaseDate,
      posterUrl: 'poster_1_1766653241303_originpost.webp',
      trailerUrl: '',
      rating: seed.rating,
      boxOffice: normalizeBoxOffice(seed.boxOffice),
      status: seed.status,
      createdAt: now,
      updatedAt: now,
    };

    movies.push(newMovie);
    existedTitles.add(seed.title);
    changed = true;
  }

  return changed;
};

const normalizeAccountValue = (value: string): string => value.trim();
const accountKey = (value: string): string => normalizeAccountValue(value).toLocaleLowerCase('zh-CN');

const buildUniqueAccount = (baseValue: string, usedKeys: Set<string>, fallbackSeed: string): string => {
  const cleanedBase = normalizeAccountValue(baseValue);
  const safeBase = cleanedBase || `user${fallbackSeed}`;
  let candidate = safeBase;
  let suffix = 1;
  while (usedKeys.has(accountKey(candidate))) {
    candidate = `${safeBase}${suffix}`;
    suffix += 1;
  }
  usedKeys.add(accountKey(candidate));
  return candidate;
};

const ensureUserAccounts = (): boolean => {
  let changed = false;
  const used = new Set<string>();

  for (const user of users) {
    const accountFromField = normalizeAccountValue(user.account || '');
    if (accountFromField && !used.has(accountKey(accountFromField))) {
      used.add(accountKey(accountFromField));
      if (user.account !== accountFromField) {
        user.account = accountFromField;
        changed = true;
      }
      continue;
    }

    const fallbackBase =
      normalizeAccountValue(user.username || '') ||
      normalizeAccountValue(user.email.split('@')[0] || '') ||
      '';
    const account = buildUniqueAccount(fallbackBase, used, user.id);
    if (user.account !== account) {
      user.account = account;
      changed = true;
    }
  }

  return changed;
};

const ensureUserStatuses = (): boolean => {
  let changed = false;

  for (const user of users) {
    if (!user.status) {
      user.status = 'active';
      changed = true;
    }
  }

  return changed;
};

const ensureDemoCustomers = (): boolean => {
  let changed = false;
  const targetCount = DEMO_TARGETS.customerUsers;
  const existingCustomerSlots = users.filter((user) => user.role === 'customer').length;
  if (existingCustomerSlots >= targetCount) {
    return false;
  }

  const now = Date.now();
  const existedAccounts = new Set(
    users.map((user) => (user.account || '').trim().toLocaleLowerCase('zh-CN')).filter(Boolean)
  );
  const existedUsernames = new Set(users.map((user) => user.username));
  const existedEmails = new Set(users.map((user) => user.email));

  for (let i = 1; i <= targetCount; i += 1) {
    const account = `customer${i}`;
    if (existedAccounts.has(account.toLocaleLowerCase('zh-CN'))) {
      continue;
    }

    const username = `影迷${i}`;
    if (existedUsernames.has(username)) {
      continue;
    }

    const numericSuffix = String(i).padStart(2, '0');
    const email = `customer${numericSuffix}@example.com`;
    if (existedEmails.has(email)) {
      continue;
    }

    const createdAt = new Date(now - i * 24 * 60 * 60 * 1000);
    users.push({
      id: getNextNumericId(users),
      account,
      username,
      email,
      password: '123456',
      role: 'customer',
      status: 'active',
      phone: `1390000${String(i).padStart(4, '0')}`,
      balance: 1000 + (i % 8) * 250,
      avatarUrl: 'origin.jpg',
      createdAt,
      updatedAt: createdAt,
    });
    existedAccounts.add(account.toLocaleLowerCase('zh-CN'));
    existedUsernames.add(username);
    existedEmails.add(email);
    changed = true;
  }

  return changed;
};

const ensureActorProfiles = (): boolean => {
  let changed = false;

  for (const actor of actors) {
    const targetAvatar = actor.avatarUrl || DEFAULT_ACTOR_AVATAR;
    if (actor.avatarUrl !== targetAvatar) {
      actor.avatarUrl = targetAvatar;
      changed = true;
    }

    const mappedBio = ACTOR_BIO_LIBRARY[actor.name] || buildFallbackActorBio(actor.name);
    if (!actor.bio || actor.bio.trim().length < 30) {
      actor.bio = mappedBio;
      changed = true;
    }
  }

  const hasCastSyncChanges = syncMoviesWithActors(movies, actors);
  if (hasCastSyncChanges) {
    changed = true;
  }

  return changed;
};

const ensureLocalMediaAssets = (): boolean => {
  let changed = false;
  const actorAvatarByName = new Map<string, string>();

  for (const actor of actors) {
    const localAvatar = resolveUploadedImage('actors', actor.name);
    if (localAvatar && actor.avatarUrl !== localAvatar) {
      actor.avatarUrl = localAvatar;
      changed = true;
    }

    actorAvatarByName.set(
      toActorNameKey(actor.name),
      actor.avatarUrl || localAvatar || DEFAULT_ACTOR_AVATAR
    );
  }

  for (const movie of movies) {
    const localPoster = resolveUploadedImage('posters', movie.title);
    if (localPoster && movie.posterUrl !== localPoster) {
      movie.posterUrl = localPoster;
      changed = true;
    }

    if (!movie.posterUrl) {
      movie.posterUrl = DEFAULT_POSTER;
      changed = true;
    }

    const normalizedCast = (movie.actors || []).map((actor) => {
      const localAvatar =
        resolveUploadedImage('actors', actor.name) ||
        actorAvatarByName.get(toActorNameKey(actor.name)) ||
        actor.avatarUrl ||
        DEFAULT_ACTOR_AVATAR;

      if (actor.avatarUrl !== localAvatar) {
        changed = true;
      }

      return {
        ...actor,
        avatarUrl: localAvatar,
      };
    });

    if (normalizedCast.length !== (movie.actors || []).length) {
      changed = true;
    }

    movie.actors = normalizedCast;
  }

  return changed;
};

const ensureDemoScreenings = (): boolean => {
  if (cinemas.length === 0 || movies.length === 0) {
    return false;
  }

  let changed = false;
  const targetCount = Math.max(DEMO_TARGETS.totalScreenings, screenings.length);
  let i = screenings.length;

  while (screenings.length < targetCount) {
    const movie = movies[i % movies.length];
    const cinema = cinemas[i % cinemas.length];
    const screenNumber = (i % Math.max(cinema.totalScreens, 1)) + 1;

    const dayOffset = (i % 40) - 12; // 过去与未来都覆盖，便于测试不同订单状态
    const hourBase = 10 + (i % 4) * 3;
    const startTime = new Date(
      Date.now() + dayOffset * 24 * 60 * 60 * 1000 + hourBase * 60 * 60 * 1000
    );

    screenings.push({
      id: getNextNumericId(screenings),
      movieId: movie.id,
      cinemaId: cinema.id,
      screenNumber,
      startTime,
      price: 48 + (i % 6) * 8,
      availableSeats: 50 + (i % 30),
      totalSeats: 80,
      status: 'scheduled',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    i += 1;
    changed = true;
  }

  return changed;
};

const ensureDemoOrders = (): boolean => {
  const customers = users.filter(
    (user) => user.role === 'customer' && !isUserDeactivated(user)
  );
  if (customers.length === 0 || screenings.length === 0) {
    return false;
  }

  let changed = false;
  const targetCount = Math.max(DEMO_TARGETS.totalOrders, orders.length);
  const statusCycle: Order['status'][] = [
    'paid',
    'ticket_collected',
    'completed',
    'cancelled',
    'refunded',
  ];

  while (orders.length < targetCount) {
    const i = orders.length;
    const customer = customers[i % customers.length];
    const screening = screenings[i % screenings.length];
    const seatCount = i % 4 === 0 ? 2 : 1;
    const rowBase = i % 8;
    const seatNumberBase = (i * 3) % 10;
    const now = Date.now();
    const createdAt = new Date(now - (i + 1) * 5 * 60 * 60 * 1000);
    const status = statusCycle[i % statusCycle.length];

    const selectedSeats: Seat[] = Array.from({ length: seatCount }).map((_, seatOffset) => {
      const row = String.fromCharCode(65 + ((rowBase + seatOffset) % 8));
      const number = ((seatNumberBase + seatOffset) % 10) + 1;
      return {
        id: `${screening.cinemaId}-${screening.screenNumber}-${row}-${number}`,
        cinemaId: screening.cinemaId,
        screenNumber: screening.screenNumber,
        row,
        number,
        type: row <= 'B' ? 'vip' : 'regular',
        status: 'occupied',
      };
    });

    const totalPrice = Number((screening.price * seatCount).toFixed(2));
    const order: Order = {
      id: getNextNumericId(orders),
      userId: customer.id,
      screeningId: screening.id,
      seats: selectedSeats,
      totalPrice,
      status,
      paymentMethod: 'balance',
      createdAt,
      updatedAt: createdAt,
    };

    if (status === 'refunded') {
      order.refundReason = 'customer_request';
      order.refundTime = new Date(createdAt.getTime() + 2 * 60 * 60 * 1000);
      order.refundFee = Number((Math.max(2, totalPrice * 0.06)).toFixed(2));
      order.refundFeeDescription = '测试数据：按比例收取手续费';
      order.updatedAt = order.refundTime;
    }

    orders.push(order);
    changed = true;
  }

  return changed;
};

const buildReviewContent = (
  movieTitle: string,
  rating: number,
  index: number
): string => {
  const positiveTemplates = [
    `《${movieTitle}》真的好看，节奏很稳，情绪也被带进去了，看完还想再刷一遍。`,
    `这部《${movieTitle}》比我预期好不少，几个关键段落很抓人，完全不拖沓。`,
    `刚看完《${movieTitle}》，整体很过瘾，演员状态在线，故事推进也很顺。`,
    `《${movieTitle}》属于越看越上头那种，细节做得挺用心，推荐去影院看。`,
  ];
  const neutralTemplates = [
    `《${movieTitle}》整体还不错，剧情能看得进去，个别地方慢一点但影响不大。`,
    `看完《${movieTitle}》感觉中上，优点和短板都挺明显，总体值回票价。`,
    `《${movieTitle}》有亮点，完成度可以，适合周末放松看一场。`,
    `这部《${movieTitle}》不算惊艳，但叙事清楚，角色关系也比较容易代入。`,
  ];
  const criticalTemplates = [
    `《${movieTitle}》有想法，但执行一般，后半段稍微有点拖。`,
    `刚看完《${movieTitle}》，前面还行，后面有些地方没接住，观感一般。`,
    `这部《${movieTitle}》能看，但没有特别打动我，节奏和人物动机还可以再打磨。`,
    `《${movieTitle}》优缺点都挺明显，属于不踩雷但也没太多惊喜的类型。`,
  ];

  if (rating >= 4.5) {
    return positiveTemplates[index % positiveTemplates.length];
  }
  if (rating >= 3.5) {
    return neutralTemplates[index % neutralTemplates.length];
  }
  return criticalTemplates[index % criticalTemplates.length];
};

const stripLeadingUsernamePrefix = (content: string, userName: string): string => {
  const trimmed = content.trim();
  if (!trimmed || !userName) {
    return trimmed;
  }

  const escaped = userName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return trimmed.replace(new RegExp(`^${escaped}\\s*[：:]\\s*`), '').trim();
};

const hasLegacyRobotTone = (content: string): boolean =>
  /整体超出预期|完成度不错|叙事清晰|角色关系明确|属于可看但不惊艳|人物动机交代不够充分/.test(
    content
  );

const normalizeReviewLanguage = (): boolean => {
  let changed = false;

  for (const review of reviews) {
    const user = users.find((item) => item.id === review.userId);
    const movie = movies.find((item) => item.id === review.movieId);
    const movieTitle = movie?.title || '这部片';
    const rating = typeof review.rating === 'number' ? review.rating : 3.8;
    const indexSeed = toNumericId(review.id) + toNumericId(review.movieId) + toNumericId(review.userId);

    const withoutPrefix = user
      ? stripLeadingUsernamePrefix(review.content || '', user.username || '')
      : (review.content || '').trim();

    let normalized = withoutPrefix;
    if (!normalized || hasLegacyRobotTone(normalized)) {
      normalized = buildReviewContent(movieTitle, rating, indexSeed);
    }

    if (normalized !== review.content) {
      review.content = normalized;
      review.updatedAt = new Date();
      changed = true;
    }
  }

  return changed;
};

const ensureDemoReviews = (): boolean => {
  let changed = normalizeReviewLanguage();

  const customers = users.filter(
    (user) => user.role === 'customer' && !isUserDeactivated(user)
  );
  if (customers.length === 0 || movies.length === 0) {
    return changed;
  }

  const targetCount = Math.max(DEMO_TARGETS.totalReviews, reviews.length);
  const existingKeys = new Set(reviews.map((review) => `${review.userId}::${review.movieId}`));

  for (let cIndex = 0; cIndex < customers.length && reviews.length < targetCount; cIndex += 1) {
    const customer = customers[cIndex];
    for (let mIndex = 0; mIndex < movies.length && reviews.length < targetCount; mIndex += 1) {
      const movie = movies[mIndex];
      const reviewKey = `${customer.id}::${movie.id}`;
      if (existingKeys.has(reviewKey)) {
        continue;
      }

      const shouldCreate = (cIndex + mIndex) % 2 === 0 || reviews.length < DEMO_TARGETS.totalReviews;
      if (!shouldCreate) {
        continue;
      }

      const scoreRaw = 3 + ((cIndex * 7 + mIndex * 5) % 20) / 10;
      const rating = Number(Math.max(2.8, Math.min(4.9, scoreRaw)).toFixed(1));
      const createdAt = new Date(Date.now() - (cIndex * 5 + mIndex) * 60 * 60 * 1000);

      const likedUserIds = customers
        .filter((item) => item.id !== customer.id)
        .filter((item, idx) => (toNumericId(item.id) + mIndex + idx) % 7 === 0)
        .slice(0, 8)
        .map((item) => item.id);

      reviews.push({
        id: getNextNumericId(reviews),
        movieId: movie.id,
        userId: customer.id,
        rating,
        content: buildReviewContent(movie.title, rating, reviews.length),
        isSpoiler: (cIndex + mIndex) % 6 === 0,
        likes: likedUserIds.length,
        likedUserIds,
        createdAt,
        updatedAt: createdAt,
      });
      existingKeys.add(reviewKey);
      changed = true;
    }
  }

  return changed;
};

const ensureDemoMovieWatchStatuses = (): boolean => {
  const customers = users.filter(
    (user) => user.role === 'customer' && !isUserDeactivated(user)
  );
  if (customers.length === 0 || movies.length === 0) {
    return false;
  }

  let changed = false;
  const statusByKey = new Map<string, MovieWatchStatus>();
  for (const watchStatus of movieWatchStatuses) {
    statusByKey.set(`${watchStatus.userId}::${watchStatus.movieId}`, watchStatus);
  }

  // 评论过电影的账号默认标记为“看过”，保证公开主页有足够真实数据。
  for (const review of reviews) {
    const key = `${review.userId}::${review.movieId}`;
    const existing = statusByKey.get(key);
    if (existing) {
      if (existing.status !== 'watched') {
        existing.status = 'watched';
        existing.updatedAt = new Date();
        changed = true;
      }
      continue;
    }

    const createdAt = new Date(review.createdAt || Date.now());
    const created: MovieWatchStatus = {
      id: getNextNumericId(movieWatchStatuses),
      userId: review.userId,
      movieId: review.movieId,
      status: 'watched',
      createdAt,
      updatedAt: createdAt,
    };
    movieWatchStatuses.push(created);
    statusByKey.set(key, created);
    changed = true;
  }

  const targetCount = Math.max(DEMO_TARGETS.totalMovieWatchStatuses, movieWatchStatuses.length);
  let cursor = 0;
  const maxCursor = customers.length * movies.length * 3;

  while (movieWatchStatuses.length < targetCount && cursor < maxCursor) {
    const customer = customers[cursor % customers.length];
    const movie = movies[Math.floor(cursor / customers.length) % movies.length];
    cursor += 1;

    const key = `${customer.id}::${movie.id}`;
    if (statusByKey.has(key)) {
      continue;
    }

    const seededStatus: MovieWatchStatusType =
      (toNumericId(customer.id) + toNumericId(movie.id) + cursor) % 4 === 0 ? 'watched' : 'want';
    const createdAt = new Date(Date.now() - cursor * 60 * 60 * 1000);
    const created: MovieWatchStatus = {
      id: getNextNumericId(movieWatchStatuses),
      userId: customer.id,
      movieId: movie.id,
      status: seededStatus,
      createdAt,
      updatedAt: createdAt,
    };
    movieWatchStatuses.push(created);
    statusByKey.set(key, created);
    changed = true;
  }

  return changed;
};

const ensureDemoRecommendationFeedbacks = (): boolean => {
  const customers = users.filter(
    (user) => user.role === 'customer' && !isUserDeactivated(user)
  );
  if (customers.length === 0 || movies.length === 0) {
    return false;
  }

  let changed = false;
  const targetCount = Math.max(
    DEMO_TARGETS.totalRecommendationFeedbacks,
    recommendationFeedbacks.length
  );
  const existingKeys = new Set(
    recommendationFeedbacks.map((feedback) => `${feedback.userId}::${feedback.movieId}`)
  );

  for (let cIndex = 0; cIndex < customers.length && recommendationFeedbacks.length < targetCount; cIndex += 1) {
    const customer = customers[cIndex];
    for (let mIndex = 0; mIndex < movies.length && recommendationFeedbacks.length < targetCount; mIndex += 1) {
      const movie = movies[mIndex];
      const key = `${customer.id}::${movie.id}`;
      if (existingKeys.has(key)) {
        continue;
      }

      if ((cIndex + mIndex) % 4 !== 0) {
        continue;
      }

      const type: RecommendationFeedbackType =
        (cIndex + mIndex) % 8 === 0 ? 'not_interested' : 'less_like_this';
      const createdAt = new Date(Date.now() - (cIndex + mIndex + 1) * 30 * 60 * 1000);

      recommendationFeedbacks.push({
        id: getNextNumericId(recommendationFeedbacks),
        userId: customer.id,
        movieId: movie.id,
        type,
        createdAt,
        updatedAt: createdAt,
      });
      existingKeys.add(key);
      changed = true;
    }
  }

  return changed;
};

const ensureDemoDataRichness = (): boolean => {
  let changed = false;

  changed = ensureDemoMovies() || changed;
  changed = ensureUserStatuses() || changed;
  changed = ensureUserAccounts() || changed;
  changed = ensureDemoCustomers() || changed;
  changed = ensureActorProfiles() || changed;
  changed = ensureLocalMediaAssets() || changed;
  changed = ensureDemoScreenings() || changed;
  changed = ensureDemoOrders() || changed;
  changed = ensureDemoReviews() || changed;
  changed = ensureDemoMovieWatchStatuses() || changed;
  changed = ensureDemoRecommendationFeedbacks() || changed;

  return changed;
};

// 消息通知数据
const notifications: Notification[] = [];
const reviews: Review[] = [];
const reviewReplies: ReviewReply[] = [];
const movieWatchStatuses: MovieWatchStatus[] = [];
const recommendationFeedbacks: RecommendationFeedback[] = [];

let initialized = false;
let initializingPromise: Promise<void> | null = null;
let persistQueue: Promise<void> = Promise.resolve();

function replaceArray<T>(target: T[], next: T[]): void {
  target.splice(0, target.length, ...next);
}

async function loadPersistedDataIntoMemory(): Promise<boolean> {
  const hasData = await hasPersistedData();
  if (!hasData) {
    return false;
  }

  const data = await loadAllData();
  replaceArray(users, data.users || []);
  replaceArray(movies, data.movies || []);
  replaceArray(actors, data.actors || []);
  replaceArray(cinemas, data.cinemas || []);
  replaceArray(orders, data.orders || []);
  replaceArray(screenings, data.screenings || []);
  replaceArray(seats, data.seats || []);
  replaceArray(notifications, data.notifications || []);
  replaceArray(reviews, data.reviews || []);
  replaceArray(reviewReplies, data.reviewReplies || []);
  replaceArray(movieWatchStatuses, data.movieWatchStatuses || []);
  replaceArray(recommendationFeedbacks, data.recommendationFeedbacks || []);

  for (const movie of movies) {
    movie.boxOffice = normalizeBoxOffice(movie.boxOffice);
  }

  if (actors.length === 0) {
    replaceArray(actors, buildActorsFromMovies(movies));
  }

  const hasActorSyncChanges = syncMoviesWithActors(movies, actors);
  const hasDemoDataChanges = ensureDemoDataRichness();
  if (hasActorSyncChanges || hasDemoDataChanges) {
    await persistAllData();
  }

  return true;
}

async function persistAllData(): Promise<void> {
  persistQueue = persistQueue
    .then(() =>
      saveAllData({
        actors,
        movies,
        cinemas,
        users,
        orders,
        screenings,
        seats,
        notifications,
        reviews,
        reviewReplies,
        movieWatchStatuses,
        recommendationFeedbacks,
      })
    )
    .catch((error) => {
      console.error('写入 MySQL 失败:', error);
    });

  await persistQueue;
}

async function ensureInitialized(): Promise<void> {
  if (initialized) {
    return;
  }
  if (initializingPromise) {
    await initializingPromise;
    return;
  }

  initializingPromise = (async () => {
    try {
      const loaded = await loadPersistedDataIntoMemory();
      if (!loaded) {
        ensureDemoDataRichness();
        await persistAllData();
        initialized = true;
        return;
      }

      initialized = true;
    } catch (error) {
      console.error('初始化 MySQL 数据失败，回退默认内置数据:', error);
      await persistAllData();
      initialized = true;
    } finally {
      initializingPromise = null;
    }
  })();

  await initializingPromise;
}

const isDev = process.env.NODE_ENV !== 'production';
const debugLog = (...args: unknown[]): void => {
  if (isDev) {
    console.log(...args);
  }
};

// API函数
const apiCore = {
  async refreshDataFromStore(): Promise<boolean> {
    return loadPersistedDataIntoMemory();
  },

  // 用户相关
  async login(account: string, password: string): Promise<User | null> {
    const loginInput = account.trim().toLocaleLowerCase('zh-CN');
    const user = users.find((u) => {
      if (isUserDeactivated(u)) {
        return false;
      }

      if (u.password !== password) {
        return false;
      }

      const accountMatched = (u.account || '').toLocaleLowerCase('zh-CN') === loginInput;
      const legacyUsernameMatched = (u.username || '').toLocaleLowerCase('zh-CN') === loginInput;
      const emailMatched = (u.email || '').toLocaleLowerCase('zh-CN') === loginInput;

      return accountMatched || legacyUsernameMatched || emailMatched;
    });
    return user || null;
  },

  async register(userData: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<User> {
    const accountCandidate = normalizeAccountValue(userData.account || userData.username || '');
    const usernameCandidate = (userData.username || '').trim() || accountCandidate;
    const emailCandidate = (userData.email || '').trim().toLocaleLowerCase('zh-CN');

    if (!accountCandidate) {
      throw new Error('账号不能为空');
    }
    if (!usernameCandidate) {
      throw new Error('用户名不能为空');
    }
    if (!emailCandidate) {
      throw new Error('邮箱不能为空');
    }

    const duplicateAccount = users.find(
      (u) => normalizeAccountValue(u.account || '').toLocaleLowerCase('zh-CN') === accountCandidate.toLocaleLowerCase('zh-CN')
    );
    if (duplicateAccount) {
      throw new Error('账号已存在');
    }

    const duplicateUsername = users.find(
      (u) => (u.username || '').trim().toLocaleLowerCase('zh-CN') === usernameCandidate.toLocaleLowerCase('zh-CN')
    );
    if (duplicateUsername) {
      throw new Error('用户名已存在');
    }

    const duplicateEmail = users.find(
      (u) => (u.email || '').trim().toLocaleLowerCase('zh-CN') === emailCandidate
    );
    if (duplicateEmail) {
      throw new Error('邮箱已被注册');
    }

    // 使用时间戳生成唯一ID，避免ID冲突
    const newUserId = Date.now().toString();

    const newUser: User = {
      ...userData,
      account: accountCandidate,
      username: usernameCandidate,
      email: emailCandidate,
      id: newUserId,
      balance: userData.balance || 0,
      avatarUrl: 'origin.jpg',
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    users.push(newUser);

    // 如果注册的是影院账号，自动创建默认影院数据
    if (userData.role === 'cinema') {
      await this.createDefaultCinemaForUser(newUserId, newUser.username || '未命名影院');
    }

    // 保存到文件
    await persistAllData();

    return newUser;
  },

  // 为影院用户创建默认影院数据
  async createDefaultCinemaForUser(userId: string, name: string): Promise<void> {
    const defaultCinema: Omit<Cinema, 'id' | 'createdAt' | 'updatedAt'> = {
      userId: userId,
      name: name + '的影院',
      address: '待完善地址',
      phone: '',
      description: '新注册影院',
      totalScreens: 1,
      verificationStatus: 'pending', // 待审核状态
      avatarUrl: 'poster_1_1766653241303_originpost.webp',
    };

    await this.createCinema(defaultCinema);

    // 为新影院创建默认座位
    const newCinema = await this.getCinemaByUserId(userId);
    if (newCinema) {
      for (let screen = 1; screen <= newCinema.totalScreens; screen++) {
        for (let row = 1; row <= 8; row++) {
          for (let seat = 1; seat <= 10; seat++) {
            const newSeat: Seat = {
              id: `${newCinema.id}-${screen}-${String.fromCharCode(64 + row)}-${seat}`,
              cinemaId: newCinema.id,
              screenNumber: screen,
              row: String.fromCharCode(64 + row),
              number: seat,
              type: row <= 2 ? 'vip' : 'regular',
              status: 'available',
            };
            seats.push(newSeat);
          }
        }
      }
      await persistAllData();
    }
  },

  async updateUserBalance(userId: string, amount: number): Promise<User | null> {
    const user = users.find(u => u.id === userId);
    if (!user || isUserDeactivated(user)) {
      return null;
    }

    user.balance += amount;
    user.updatedAt = new Date();
    await persistAllData();
    return user;
  },

  async updateUserProfile(
    userId: string,
    profile: { username?: string; email?: string; phone?: string; avatarUrl?: string }
  ): Promise<User | null> {
    const user = users.find(u => u.id === userId);
    if (!user || isUserDeactivated(user)) {
      return null;
    }

    if (profile.username !== undefined) user.username = profile.username;
    if (profile.email !== undefined) user.email = profile.email;
    if (profile.phone !== undefined) user.phone = profile.phone;
    if (profile.avatarUrl !== undefined) user.avatarUrl = profile.avatarUrl;
    user.updatedAt = new Date();
    await persistAllData();
    return user;
  },

  async updateUserRole(userId: string, role: User['role']): Promise<User | null> {
    const user = users.find(u => u.id === userId);
    if (!user || isUserDeactivated(user)) {
      return null;
    }

    user.role = role;
    user.updatedAt = new Date();
    await persistAllData();
    return user;
  },

  async deactivateUser(userId: string): Promise<User | null> {
    const user = users.find(u => u.id === userId);
    if (!user) {
      return null;
    }

    if (!isUserDeactivated(user)) {
      anonymizeDeactivatedUser(user);
      await persistAllData();
    }

    return user;
  },

  async updateUser(userId: string, updateData: Partial<User>): Promise<User | null> {
    const user = users.find(u => u.id === userId);
    if (!user || isUserDeactivated(user)) {
      return null;
    }

    // 只允许更新某些字段，不包括敏感字段如id、password、role、balance等
    const allowedFields: EditableUserField[] = ['username', 'email', 'phone', 'avatarUrl'];
    allowedFields.forEach(field => {
      const value = updateData[field];
      if (value !== undefined) {
        user[field] = value;
      }
    });
    user.updatedAt = new Date();
    await persistAllData();
    return user;
  },

  async getUserById(id: string): Promise<User | null> {
    return users.find(u => u.id === id) || null;
  },

  async getUsers(): Promise<User[]> {
    return users;
  },

  // 演员相关
  async getActors(): Promise<Actor[]> {
    return actors;
  },

  async getActorById(id: string): Promise<Actor | null> {
    return actors.find((actor) => actor.id === id) || null;
  },

  async addActor(actorData: Omit<Actor, 'id'> & { id?: string }): Promise<Actor> {
    const name = normalizeActorName(actorData.name || '');
    if (!name) {
      throw new Error('演员姓名不能为空');
    }

    const existedById = actorData.id ? actors.find((actor) => actor.id === actorData.id) : null;
    if (existedById) {
      existedById.name = name;
      existedById.avatarUrl = actorData.avatarUrl || existedById.avatarUrl || DEFAULT_ACTOR_AVATAR;
      existedById.bio = actorData.bio?.trim() || existedById.bio;
      syncMoviesWithActors(movies, actors);
      await persistAllData();
      return existedById;
    }

    const existedByName = findActorByName(name);
    if (existedByName) {
      existedByName.avatarUrl =
        actorData.avatarUrl || existedByName.avatarUrl || DEFAULT_ACTOR_AVATAR;
      existedByName.bio = actorData.bio?.trim() || existedByName.bio;
      syncMoviesWithActors(movies, actors);
      await persistAllData();
      return existedByName;
    }

    const newActor: Actor = {
      id: actorData.id?.trim() || getNextNumericId(actors),
      name,
      avatarUrl: actorData.avatarUrl || DEFAULT_ACTOR_AVATAR,
      bio: actorData.bio?.trim() || undefined,
    };

    actors.push(newActor);
    await persistAllData();
    return newActor;
  },

  async updateActor(actorId: string, actorData: Partial<Omit<Actor, 'id'>>): Promise<Actor | null> {
    const actor = actors.find((item) => item.id === actorId);
    if (!actor) {
      return null;
    }

    if (actorData.name !== undefined) {
      const name = normalizeActorName(actorData.name);
      if (!name) {
        throw new Error('演员姓名不能为空');
      }
      actor.name = name;
    }
    if (actorData.avatarUrl !== undefined) {
      actor.avatarUrl = actorData.avatarUrl || DEFAULT_ACTOR_AVATAR;
    }
    if (actorData.bio !== undefined) {
      actor.bio = actorData.bio?.trim() || undefined;
    }

    syncMoviesWithActors(movies, actors);
    await persistAllData();
    return actor;
  },

  async deleteActor(actorId: string): Promise<boolean> {
    const actorIndex = actors.findIndex((actor) => actor.id === actorId);
    if (actorIndex === -1) {
      return false;
    }

    actors.splice(actorIndex, 1);

    for (const movie of movies) {
      const prevLength = movie.actors.length;
      movie.actors = movie.actors.filter((actor) => actor.id !== actorId);
      if (movie.actors.length !== prevLength) {
        movie.updatedAt = new Date();
      }
    }

    await persistAllData();
    return true;
  },

  // 电影相关
  async getMovies(): Promise<Movie[]> {
    return movies;
  },

  async getMovieById(id: string): Promise<Movie | null> {
    return movies.find(m => m.id === id) || null;
  },

  async addMovie(movieData: EditableMovieData): Promise<Movie> {
    const normalizedMovieData = normalizeMovieEditableData(movieData);
    if (!normalizedMovieData.title) {
      throw new Error('电影名称不能为空');
    }

    const normalizedActors = resolveMovieActors(normalizedMovieData.actors);
    const newMovie: Movie = {
      ...normalizedMovieData,
      actors: normalizedActors,
      id: Date.now().toString(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    movies.push(newMovie);

    // 保存到文件
    await persistAllData();

    return newMovie;
  },

  async updateMovie(movieId: string, movieData: EditableMovieData): Promise<Movie | null> {
    const movieIndex = movies.findIndex(m => m.id === movieId);
    if (movieIndex === -1) {
      return null;
    }

    const normalizedMovieData = normalizeMovieEditableData(movieData, movies[movieIndex]);
    if (!normalizedMovieData.title) {
      throw new Error('电影名称不能为空');
    }

    const normalizedActors = resolveMovieActors(normalizedMovieData.actors);

    movies[movieIndex] = {
      ...movies[movieIndex],
      ...normalizedMovieData,
      actors: normalizedActors,
      updatedAt: new Date(),
    };

    // 保存到文件
    await persistAllData();

    return movies[movieIndex];
  },

  async deleteMovie(movieId: string): Promise<boolean> {
    const movieIndex = movies.findIndex(m => m.id === movieId);
    if (movieIndex === -1) {
      return false;
    }

    // 先删除关联场次（会触发已支付订单退款），避免留下脏订单数据
    const relatedScreeningIds = screenings
      .filter(screening => screening.movieId === movieId)
      .map(screening => screening.id);

    for (const screeningId of relatedScreeningIds) {
      await this.deleteScreening(screeningId);
    }

    movies.splice(movieIndex, 1);

    // 保存到文件
    await persistAllData();

    return true;
  },

  // 影院相关
  async getCinemas(onlyVerified = false): Promise<Cinema[]> {
    if (onlyVerified) {
      return cinemas.filter(c => c.verificationStatus === 'approved');
    }
    return cinemas;
  },

  async getCinemaById(id: string): Promise<Cinema | null> {
    return cinemas.find(c => c.id === id) || null;
  },

  async getCinemaByUserId(userId: string): Promise<Cinema | null> {
    return cinemas.find(c => c.userId === userId) || null;
  },

  async createCinema(cinemaData: Omit<Cinema, 'id' | 'createdAt' | 'updatedAt'>): Promise<Cinema> {
    const maxId = cinemas.length > 0 ? Math.max(...cinemas.map(c => parseInt(c.id, 10) || 0)) : 0;
    const newId = (maxId + 1).toString();

    const newCinema: Cinema = {
      ...cinemaData,
      id: newId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    cinemas.push(newCinema);

    // 保存到文件
    await persistAllData();

    return newCinema;
  },

  async updateCinema(cinemaId: string, cinemaData: Partial<Omit<Cinema, 'id' | 'createdAt' | 'updatedAt'>>): Promise<Cinema | null> {
    const cinemaIndex = cinemas.findIndex(c => c.id === cinemaId);
    if (cinemaIndex === -1) {
      return null;
    }

    cinemas[cinemaIndex] = {
      ...cinemas[cinemaIndex],
      ...cinemaData,
      updatedAt: new Date(),
    };

    await persistAllData();
    return cinemas[cinemaIndex];
  },

  async updateCinemaVerification(cinemaId: string, status: 'approved' | 'rejected', rejectionReason?: string): Promise<Cinema | null> {
    const cinema = cinemas.find(c => c.id === cinemaId);
    if (cinema) {
      cinema.verificationStatus = status;
      if (status === 'rejected' && rejectionReason) {
        if (!cinema.verificationData) {
          cinema.verificationData = {
            realName: '',
            idCardNumber: '',
            idCardFrontUrl: '',
            idCardBackUrl: '',
            businessLicenseUrl: '',
          };
        }
        cinema.verificationData.rejectionReason = rejectionReason;
      }
      cinema.updatedAt = new Date();
      await persistAllData();
    }
    return cinema || null;
  },

  // 计算场次结束时间的辅助函数
  calculateScreeningEndTime(startTime: Date, movieDuration: number): Date {
    // 结束时间 = 开始时间 + 电影时长
    return new Date(startTime.getTime() + movieDuration * 60 * 1000);
  },

  // 场次相关
  async getScreenings(movieId?: string, cinemaId?: string): Promise<Screening[]> {
    debugLog('getScreenings called - movieId:', movieId, 'cinemaId:', cinemaId, 'total screenings:', screenings.length, 'all IDs:', screenings.map(s => s.id));
    
    let filteredScreenings = screenings;
    if (movieId) {
      filteredScreenings = filteredScreenings.filter(s => s.movieId === movieId);
    }
    if (cinemaId) {
      filteredScreenings = filteredScreenings.filter(s => s.cinemaId === cinemaId);
    }
    
    debugLog('After filtering - filtered count:', filteredScreenings.length);
    
    // 为每个场次动态添加计算后的结束时间
    const screeningsWithEndTime = filteredScreenings.map(screening => {
      const movie = movies.find(m => m.id === screening.movieId);
      if (movie) {
        const screeningWithEndTime: ScreeningWithEndTime = {
          ...screening,
          endTime: this.calculateScreeningEndTime(new Date(screening.startTime), movie.duration),
        };
        return screeningWithEndTime;
      }
      return screening;
    });
    
    return screeningsWithEndTime;
  },

  async addScreening(screeningData: Omit<Screening, 'id' | 'createdAt' | 'updatedAt'>): Promise<Screening> {
    const { movieId, startTime } = screeningData;
    
    // 验证放映时间必须大于当前时间
    const startTimeDate = new Date(startTime);
    const now = new Date();
    if (startTimeDate <= now) {
      throw new Error('放映时间必须大于当前时间');
    }
    
    // 获取电影信息以计算结束时间和验证上映日期
    const movie = await this.getMovieById(movieId);
    if (!movie) {
      throw new Error('电影不存在');
    }
    
    // 对于即将上映的电影，验证场次开始时间必须大于等于上映日期
    if (movie.status === 'coming_soon' && movie.releaseDate) {
      const releaseDate = new Date(movie.releaseDate);
      if (startTimeDate < releaseDate) {
        throw new Error(`即将上映电影的场次开始时间不能早于上映日期 ${movie.releaseDate}`);
      }
    }
    
    // 计算结束时间：开始时间 + 电影时长
    const endTime = new Date(startTimeDate.getTime() + movie.duration * 60 * 1000);
    
    // 生成唯一的场次ID：基于现有最大ID + 1
    const maxId = screenings.length > 0 ? Math.max(...screenings.map(s => parseInt(s.id) || 0)) : 0;
    const newId = (maxId + 1).toString();
    
    const newScreening: Screening = {
      ...screeningData,
      id: newId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    
    screenings.push(newScreening);
    await persistAllData();
    
    // 返回包含endTime的场次信息
    const result: ScreeningWithEndTime = { ...newScreening, endTime };
    return result;
  },

  async updateScreeningAvailableSeats(screeningId: string, availableSeats: number): Promise<Screening | null> {
    const screening = screenings.find(s => s.id === screeningId);
    if (screening) {
      screening.availableSeats = availableSeats;
      screening.updatedAt = new Date();
      await persistAllData();
    }
    return screening || null;
  },

  async updateScreening(id: string, updateData: Partial<Omit<Screening, 'id' | 'createdAt' | 'updatedAt'>>): Promise<Screening | null> {
    const screeningIndex = screenings.findIndex(s => s.id === id);
    if (screeningIndex === -1) {
      return null;
    }

    const existingScreening = screenings[screeningIndex];
    
    // 如果更新了电影或放映时间，需要重新计算结束时间
    if (updateData.movieId || updateData.startTime) {
      const movieId = updateData.movieId || existingScreening.movieId;
      const startTime = updateData.startTime || existingScreening.startTime;
      
      // 验证放映时间必须大于当前时间
      const startTimeDate = new Date(startTime);
      const now = new Date();
      if (startTimeDate <= now) {
        throw new Error('放映时间必须大于当前时间');
      }
      
      // 获取电影信息以计算结束时间和验证上映日期
      const movie = await this.getMovieById(movieId);
      if (!movie) {
        throw new Error('电影不存在');
      }
      
      // 对于即将上映的电影，验证场次开始时间必须大于等于上映日期
      if (movie.status === 'coming_soon' && movie.releaseDate) {
        const releaseDate = new Date(movie.releaseDate);
        if (startTimeDate < releaseDate) {
          throw new Error(`即将上映电影的场次开始时间不能早于上映日期 ${movie.releaseDate}`);
        }
      }
      
      // 计算结束时间：开始时间 + 电影时长
      const endTime = new Date(startTimeDate.getTime() + movie.duration * 60 * 1000);
      
      // 创建更新后的场次对象
      const updatedScreening: ScreeningWithEndTime = {
        ...existingScreening,
        ...updateData,
        updatedAt: new Date(),
        endTime,
      };
      
      screenings[screeningIndex] = updatedScreening;
      await persistAllData();
      return updatedScreening;
    } else {
      // 如果没有更新电影或放映时间，直接更新其他字段
      screenings[screeningIndex] = {
        ...existingScreening,
        ...updateData,
        updatedAt: new Date(),
      };
      await persistAllData();
      return screenings[screeningIndex];
    }
  },

  async getScreeningById(screeningId: string): Promise<Screening | null> {
    debugLog('getScreeningById - 查找场次:', { screeningId, 当前场次总数: screenings.length, 所有场次ID: screenings.map(s => s.id) });
    
    const screening = screenings.find(s => s.id === screeningId);
    if (screening) {
      // 动态计算endTime
      const movie = movies.find(m => m.id === screening.movieId);
      const startTime = screening.startTime instanceof Date ? screening.startTime : new Date(screening.startTime);
      const endTime = new Date(startTime.getTime() + (movie?.duration || 120) * 60000);
      const screeningWithEndTime: ScreeningWithEndTime = { ...screening, endTime };
      debugLog('getScreeningById - 找到场次:', { screeningId, movieId: screening.movieId, startTime: screening.startTime, endTime, 电影: movie?.title });
      return screeningWithEndTime;
    } else {
      debugLog('getScreeningById - 未找到场次:', screeningId, '现有场次数量:', screenings.length, '所有场次ID:', screenings.map(s => s.id));
    }
    return null;
  },

  async deleteScreening(id: string): Promise<boolean> {
    const screening = screenings.find(s => s.id === id);
    if (!screening) {
      return false;
    }

    // 获取该场次的所有有效订单并进行退款（排除已取消和已退票的订单）
    const screeningOrders = orders.filter(order => 
      order.screeningId === id && 
      (order.status === 'paid' || order.status === 'ticket_collected')
    );

    debugLog(`删除场次 ${id}，需要退款 ${screeningOrders.length} 个订单`);

    // 逐个退款订单
    for (const order of screeningOrders) {
      const refundResult = await this.refundOrder(order.id, 'cinema_cancelled');
      if (refundResult.error) {
        console.error(`退款订单 ${order.id} 失败:`, refundResult.error);
      } else {
        debugLog(`订单 ${order.id} 退款成功`);
      }
    }

    // 删除场次
    const screeningIndex = screenings.findIndex(s => s.id === id);
    screenings.splice(screeningIndex, 1);
    await persistAllData();
    
    debugLog(`场次 ${id} 删除完成`);
    return true;
  },

  // 座位相关
  async getSeats(cinemaId: string, screenNumber: number): Promise<Seat[]> {
    return seats.filter(s => s.cinemaId === cinemaId && s.screenNumber === screenNumber);
  },

  async getSeatsWithOrders(cinemaId: string, screenNumber: number, screeningId: string): Promise<Seat[]> {
    // 获取场次信息以确定座位总数
    const screening = screenings.find(s => s.id === screeningId);
    const totalSeats = screening?.totalSeats || 80;
    
    // 计算座位布局
    const layouts = [
      { rows: 5, seatsPerRow: 8, total: 40 },   // 40座
      { rows: 6, seatsPerRow: 8, total: 48 },   // 48座  
      { rows: 6, seatsPerRow: 9, total: 54 },   // 54座
      { rows: 6, seatsPerRow: 10, total: 60 },  // 60座
      { rows: 7, seatsPerRow: 10, total: 70 },  // 70座
      { rows: 8, seatsPerRow: 10, total: 80 },  // 80座
      { rows: 9, seatsPerRow: 10, total: 90 },  // 90座
      { rows: 10, seatsPerRow: 10, total: 100 },// 100座
      { rows: 12, seatsPerRow: 12, total: 144 },// 144座
    ];

    // 找到最适合的布局
    let selectedLayout = layouts[layouts.length - 1]; // 默认最大布局
    for (const layout of layouts) {
      if (totalSeats <= layout.total) {
        selectedLayout = layout;
        break;
      }
    }

    // 获取该场次的所有有效订单（排除已取消和已退票的订单）
    const screeningOrders = orders.filter(order => 
      order.screeningId === screeningId && 
      order.status !== 'cancelled' && 
      order.status !== 'refunded'
    );
    
    // 获取已售座位
    const occupiedSeatIds = screeningOrders.flatMap(order => 
      order.seats.map(seat => seat.id)
    );
    
    // 动态生成座位
    const dynamicSeats: Seat[] = [];
    let seatsToShow = totalSeats;

    for (let row = 1; row <= selectedLayout.rows && seatsToShow > 0; row++) {
      const rowLetter = String.fromCharCode(64 + row); // A, B, C, ...
      const seatsInThisRow = Math.min(selectedLayout.seatsPerRow, seatsToShow);
      
      for (let seatNum = 1; seatNum <= seatsInThisRow; seatNum++) {
        const seatId = `${cinemaId}-${screenNumber}-${rowLetter}-${seatNum}`;
        const isOccupied = occupiedSeatIds.includes(seatId);
        
        dynamicSeats.push({
          id: seatId,
          cinemaId,
          screenNumber,
          row: rowLetter,
          number: seatNum,
          type: row <= 2 ? 'vip' : 'regular',
          status: isOccupied ? 'occupied' : 'available'
        });
      }
      
      seatsToShow -= seatsInThisRow;
    }
    
    return dynamicSeats;
  },

  async updateSeatStatus(seatId: string, status: Seat['status']): Promise<Seat | null> {
    const seat = seats.find(s => s.id === seatId);
    if (seat) {
      seat.status = status;
      await persistAllData();
    }
    return seat || null;
  },

  // 订单相关
  async createPaidOrderAtomic(orderData: {
    userId: string;
    screeningId: string;
    seats: Seat[];
    totalPrice: number;
    paymentMethod?: string;
  }): Promise<{
    order: Order | null;
    user: User | null;
    error?: string;
    code?: number;
    conflictSeats?: string[];
    currentBalance?: number;
  }> {
    const { userId, screeningId, seats: selectedSeats, totalPrice, paymentMethod } = orderData;

    if (!Number.isFinite(totalPrice) || totalPrice <= 0) {
      return { order: null, user: null, error: '订单金额无效', code: 400 };
    }

    const screening = screenings.find(screen => screen.id === screeningId);
    if (!screening) {
      return { order: null, user: null, error: '场次不存在', code: 404 };
    }

    const movie = movies.find(item => item.id === screening.movieId);
    if (!movie) {
      return { order: null, user: null, error: '电影不存在', code: 404 };
    }

    const user = users.find(u => u.id === userId);
    if (!user) {
      return { order: null, user: null, error: '用户不存在', code: 404 };
    }

    const requestedSeatIds = selectedSeats.map(seat => seat.id);
    if (requestedSeatIds.length === 0) {
      return { order: null, user, error: '座位数据格式错误', code: 400 };
    }

    // 保护：禁止同一订单重复提交同一个座位
    const uniqueSeatIds = new Set(requestedSeatIds);
    if (uniqueSeatIds.size !== requestedSeatIds.length) {
      return { order: null, user, error: '座位数据重复', code: 400 };
    }

    // 检查该场次下所有有效订单的占座冲突
    const existingOrders = orders.filter(
      order =>
        order.screeningId === screeningId &&
        order.status !== 'cancelled' &&
        order.status !== 'refunded'
    );
    const occupiedSeatIds = new Set(
      existingOrders.flatMap(order => order.seats.map(seat => seat.id))
    );
    const conflictSeats = requestedSeatIds.filter(seatId => occupiedSeatIds.has(seatId));
    if (conflictSeats.length > 0) {
      return {
        order: null,
        user,
        error: '座位已被占用',
        code: 409,
        conflictSeats,
      };
    }

    if (screening.availableSeats < selectedSeats.length) {
      return { order: null, user, error: '余票不足', code: 409 };
    }

    if (user.balance < totalPrice) {
      return {
        order: null,
        user,
        error: '余额不足',
        code: 400,
        currentBalance: user.balance,
      };
    }

    const maxId = orders.length > 0 ? Math.max(...orders.map(order => parseInt(order.id, 10) || 0)) : 0;
    const newId = (maxId + 1).toString();
    const now = new Date();

    const newOrder: Order = {
      userId,
      screeningId,
      seats: selectedSeats,
      totalPrice,
      status: 'paid',
      paymentMethod: paymentMethod || 'balance',
      id: newId,
      createdAt: now,
      updatedAt: now,
    };

    // 原子提交：内存一次性更新，再统一持久化，避免部分写入
    orders.push(newOrder);
    user.balance -= totalPrice;
    user.updatedAt = now;
    screening.availableSeats -= selectedSeats.length;
    screening.updatedAt = now;
    movie.boxOffice = increaseBoxOffice(movie.boxOffice, totalPrice);
    movie.updatedAt = now;

    for (const seatId of requestedSeatIds) {
      const seat = seats.find(item => item.id === seatId);
      if (seat) {
        seat.status = 'occupied';
      }
    }

    await persistAllData();
    return { order: newOrder, user };
  },

  async createOrder(orderData: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>): Promise<Order> {
    const maxId = orders.length > 0 ? Math.max(...orders.map(order => parseInt(order.id, 10) || 0)) : 0;
    const newId = (maxId + 1).toString();

    const newOrder: Order = {
      ...orderData,
      id: newId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    orders.push(newOrder);

    // 保存到文件
    await persistAllData();

    return newOrder;
  },

  async getOrders(): Promise<Order[]> {
    return orders;
  },

  async getOrdersByUserId(userId: string): Promise<Order[]> {
    debugLog('getOrdersByUserId called - userId:', userId, 'total orders:', orders.length, 'orders for this user:', orders.filter(o => o.userId === userId).length);
    return orders.filter(o => o.userId === userId).map(order => {
      // 添加用户信息到订单中
      const user = users.find(u => u.id === order.userId);
      return {
        ...order,
        user: user ? {
          id: user.id,
          username: user.username
        } : null
      };
    });
  },

  async getOrdersByCinema(cinemaId: string): Promise<Order[]> {
    return orders.filter(o => {
      const screening = screenings.find(s => s.id === o.screeningId);
      return screening?.cinemaId === cinemaId;
    }).map(order => {
      // 添加用户信息到订单中
      const user = users.find(u => u.id === order.userId);
      return {
        ...order,
        user: user ? {
          id: user.id,
          username: user.username
        } : null
      };
    });
  },

  async updateOrderStatus(orderId: string, status: Order['status']): Promise<Order | null> {
    debugLog('开始更新订单状态:', { orderId, status });

    const order = orders.find(o => o.id === orderId);
    if (order) {
      debugLog('找到订单，当前状态:', order.status, '更新为:', status);
      order.status = status;
      order.updatedAt = new Date();
      debugLog('订单状态更新完成:', order);

      // 保存到文件
      await persistAllData();
    } else {
      debugLog('未找到订单:', orderId);
    }

    return order || null;
  },

  async getOrderById(orderId: string): Promise<Order | null> {
    const order = orders.find(o => o.id === orderId);
    return order || null;
  },

  // 退款订单
  // 计算退票手续费
  calculateRefundFee(screeningStartTime: Date | string): { fee: number; description: string } {
    const now = new Date();
    const startTime = new Date(screeningStartTime);
    const hoursUntilStart = (startTime.getTime() - now.getTime()) / (1000 * 60 * 60);
    
    if (hoursUntilStart < 1) {
      return { fee: 10, description: '开场前1小时内退票，手续费10元' };
    } else if (hoursUntilStart < 12) {
      return { fee: 5, description: '开场前12小时内退票，手续费5元' };
    } else {
      return { fee: 0, description: '开场前12小时外退票，免费' };
    }
  },

  async refundOrder(orderId: string, reason?: 'cinema_cancelled' | 'customer_request'): Promise<{ order: Order | null; user: User | null; error?: string }> {
    debugLog('开始处理退款:', { orderId, reason });
    
    const order = orders.find(o => o.id === orderId);
    if (!order) {
      debugLog('未找到订单:', orderId);
      return { order: null, user: null, error: '订单不存在' };
    }

    // 检查订单状态是否允许退款
    if (order.status === 'cancelled' || order.status === 'refunded' || order.status === 'completed') {
      debugLog('订单状态不允许退款:', order.status);
      if (order.status === 'completed') {
        return { order: null, user: null, error: '已完成的订单无法退款' };
      }
      return { order: null, user: null, error: '订单状态不允许退款' };
    }

    // 获取场次信息用于计算手续费
    const screening = await this.getScreeningById(order.screeningId);
    if (!screening) {
      debugLog('未找到场次信息:', order.screeningId);
      return { order: null, user: null, error: '场次信息不存在' };
    }
    const movie = movies.find(item => item.id === screening.movieId);

    // 统一设置订单状态为已退款
    order.status = 'refunded';
    order.updatedAt = new Date();
    
    // 添加退款信息
    if (reason) {
      order.refundReason = reason === 'cinema_cancelled' ? '因场次取消而退票' : '顾客手动退票';
    }
    order.refundTime = new Date();

    // 计算手续费和实际退款金额
    let refundAmount = order.totalPrice;
    let refundFee = 0;
    let feeDescription = '';

    // 只有顾客主动退票才收取手续费，影院取消场次不收取手续费
    if (reason === 'customer_request') {
      const feeInfo = this.calculateRefundFee(screening.startTime);
      refundFee = Math.min(feeInfo.fee, order.totalPrice);
      feeDescription = feeInfo.description;
      refundAmount = order.totalPrice - refundFee;
      
      // 记录手续费信息
      order.refundFee = refundFee;
      order.refundFeeDescription = feeDescription;
    }

    // 退还用户余额
    const user = users.find(u => u.id === order.userId);
    if (user) {
      user.balance += refundAmount;
      user.updatedAt = new Date();
      if (movie) {
        movie.boxOffice = decreaseBoxOffice(movie.boxOffice, order.totalPrice);
        movie.updatedAt = new Date();
      }
      debugLog('退款完成:', { 
        orderId, 
        totalPrice: order.totalPrice,
        refundFee,
        refundAmount, 
        userNewBalance: user.balance,
        movieId: movie?.id,
        movieBoxOffice: movie?.boxOffice,
        boxOfficeDeducted: order.totalPrice,
      });
    } else {
      debugLog('未找到用户:', order.userId);
      return { order: null, user: null, error: '用户不存在' };
    }

    // 更新场次可用座位数（用户退票或影院取消场次都需要）
    if (screening.status !== 'cancelled') {
      // 释放座位，增加可用座位数
      const newAvailableSeats = screening.availableSeats + order.seats.length;
      await this.updateScreeningAvailableSeats(order.screeningId, newAvailableSeats);
      debugLog(`场次 ${order.screeningId} 可用座位数更新: ${screening.availableSeats} -> ${newAvailableSeats}`);
    }

    // 发送退款通知
    if (reason === 'cinema_cancelled') {
      // 场次取消通知
      await this.sendRefundProcessedNotification(orderId, order.totalPrice, '因场次取消而退票');
    } else {
      // 用户主动退票通知
      await this.sendRefundProcessedNotification(orderId, refundAmount, '顾客手动退票', refundFee, feeDescription);
    }

    // 保存到文件
    await persistAllData();

    return { order, user };
  },

  // 评论相关
  async getReviews(movieId?: string): Promise<Review[]> {
    if (!movieId) {
      return reviews;
    }
    return reviews.filter(review => review.movieId === movieId);
  },

  async getReviewById(reviewId: string): Promise<Review | null> {
    return reviews.find(review => review.id === reviewId) || null;
  },

  async getReviewByMovieAndUser(movieId: string, userId: string): Promise<Review | null> {
    return reviews.find(review => review.movieId === movieId && review.userId === userId) || null;
  },

  async createReview(reviewData: {
    movieId: string;
    userId: string;
    rating?: number | null;
    content: string;
    isSpoiler?: boolean;
  }): Promise<Review> {
    const maxId = reviews.length > 0 ? Math.max(...reviews.map(review => parseInt(review.id, 10) || 0)) : 0;
    const newId = (maxId + 1).toString();
    const now = new Date();

    const newReview: Review = {
      id: newId,
      movieId: reviewData.movieId,
      userId: reviewData.userId,
      rating: typeof reviewData.rating === 'number' ? reviewData.rating : null,
      content: reviewData.content,
      isSpoiler: reviewData.isSpoiler || false,
      likes: 0,
      likedUserIds: [],
      createdAt: now,
      updatedAt: now,
    };

    reviews.push(newReview);
    await persistAllData();
    return newReview;
  },

  async deleteReview(reviewId: string): Promise<boolean> {
    const reviewIndex = reviews.findIndex(review => review.id === reviewId);
    if (reviewIndex === -1) {
      return false;
    }

    reviews.splice(reviewIndex, 1);
    for (let i = reviewReplies.length - 1; i >= 0; i -= 1) {
      if (reviewReplies[i].reviewId === reviewId) {
        reviewReplies.splice(i, 1);
      }
    }
    await persistAllData();
    return true;
  },

  async toggleReviewLike(reviewId: string, userId: string): Promise<{ review: Review | null; liked: boolean }> {
    const review = reviews.find(item => item.id === reviewId);
    if (!review) {
      return { review: null, liked: false };
    }

    const hasLiked = review.likedUserIds.includes(userId);
    if (hasLiked) {
      review.likedUserIds = review.likedUserIds.filter(id => id !== userId);
      review.likes = Math.max(0, review.likes - 1);
    } else {
      review.likedUserIds.push(userId);
      review.likes += 1;
    }

    review.updatedAt = new Date();
    await persistAllData();
    return { review, liked: !hasLiked };
  },

  async getReviewReplies(reviewId?: string): Promise<ReviewReply[]> {
    if (!reviewId) {
      return reviewReplies;
    }
    return reviewReplies.filter(reply => reply.reviewId === reviewId);
  },

  async getReviewReplyById(replyId: string): Promise<ReviewReply | null> {
    return reviewReplies.find(reply => reply.id === replyId) || null;
  },

  async createReviewReply(replyData: {
    reviewId: string;
    userId: string;
    content: string;
    replyToUserId?: string;
    replyToReplyId?: string;
  }): Promise<ReviewReply> {
    const maxId = reviewReplies.length > 0
      ? Math.max(...reviewReplies.map(reply => parseInt(reply.id, 10) || 0))
      : 0;
    const newId = (maxId + 1).toString();
    const now = new Date();

    const newReply: ReviewReply = {
      id: newId,
      reviewId: replyData.reviewId,
      userId: replyData.userId,
      content: replyData.content,
      replyToUserId: replyData.replyToUserId,
      replyToReplyId: replyData.replyToReplyId,
      createdAt: now,
      updatedAt: now,
    };

    reviewReplies.push(newReply);
    await persistAllData();
    return newReply;
  },

  async deleteReviewReply(replyId: string): Promise<boolean> {
    const replyIndex = reviewReplies.findIndex(reply => reply.id === replyId);
    if (replyIndex === -1) {
      return false;
    }

    reviewReplies.splice(replyIndex, 1);
    await persistAllData();
    return true;
  },

  async getMovieWatchStatuses(filter?: {
    userId?: string;
    movieId?: string;
    status?: MovieWatchStatusType;
  }): Promise<MovieWatchStatus[]> {
    return movieWatchStatuses.filter((item) => {
      if (filter?.userId && item.userId !== filter.userId) {
        return false;
      }
      if (filter?.movieId && item.movieId !== filter.movieId) {
        return false;
      }
      if (filter?.status && item.status !== filter.status) {
        return false;
      }
      return true;
    });
  },

  async getMovieWatchStatus(
    userId: string,
    movieId: string
  ): Promise<MovieWatchStatus | null> {
    return (
      movieWatchStatuses.find((item) => item.userId === userId && item.movieId === movieId) || null
    );
  },

  async toggleMovieWatchStatus(
    userId: string,
    movieId: string,
    status: MovieWatchStatusType
  ): Promise<{ status: MovieWatchStatus | null; removed: boolean }> {
    const existingIndex = movieWatchStatuses.findIndex(
      (item) => item.userId === userId && item.movieId === movieId
    );

    if (existingIndex >= 0) {
      const existing = movieWatchStatuses[existingIndex];
      if (existing.status === status) {
        movieWatchStatuses.splice(existingIndex, 1);
        await persistAllData();
        return { status: null, removed: true };
      }

      existing.status = status;
      existing.updatedAt = new Date();
      await persistAllData();
      return { status: existing, removed: false };
    }

    const now = new Date();
    const created: MovieWatchStatus = {
      id: getNextNumericId(movieWatchStatuses),
      userId,
      movieId,
      status,
      createdAt: now,
      updatedAt: now,
    };
    movieWatchStatuses.push(created);
    await persistAllData();
    return { status: created, removed: false };
  },

  async getRecommendationFeedbacks(userId?: string): Promise<RecommendationFeedback[]> {
    if (!userId) {
      return recommendationFeedbacks;
    }
    return recommendationFeedbacks.filter((feedback) => feedback.userId === userId);
  },

  async getRecommendationFeedbackByUserAndMovie(
    userId: string,
    movieId: string
  ): Promise<RecommendationFeedback | null> {
    return (
      recommendationFeedbacks.find(
        (feedback) => feedback.userId === userId && feedback.movieId === movieId
      ) || null
    );
  },

  async createOrUpdateRecommendationFeedback(feedbackData: {
    userId: string;
    movieId: string;
    type: RecommendationFeedbackType;
  }): Promise<RecommendationFeedback> {
    const now = new Date();
    const existing = recommendationFeedbacks.find(
      (feedback) =>
        feedback.userId === feedbackData.userId && feedback.movieId === feedbackData.movieId
    );

    if (existing) {
      existing.type = feedbackData.type;
      existing.updatedAt = now;
      await persistAllData();
      return existing;
    }

    const maxId =
      recommendationFeedbacks.length > 0
        ? Math.max(...recommendationFeedbacks.map((feedback) => parseInt(feedback.id, 10) || 0))
        : 0;
    const newId = (maxId + 1).toString();

    const created: RecommendationFeedback = {
      id: newId,
      userId: feedbackData.userId,
      movieId: feedbackData.movieId,
      type: feedbackData.type,
      createdAt: now,
      updatedAt: now,
    };

    recommendationFeedbacks.push(created);
    await persistAllData();
    return created;
  },

  // 通知相关
  async getNotifications(userId?: string): Promise<Notification[]> {
    if (userId) {
      return notifications.filter(n => n.userId === userId);
    }
    return notifications;
  },

  async createNotification(notificationData: Omit<Notification, 'id' | 'createdAt' | 'updatedAt'>): Promise<Notification> {
    const maxId = notifications.length > 0
      ? Math.max(...notifications.map(notification => parseInt(notification.id, 10) || 0))
      : 0;
    const newId = (maxId + 1).toString();

    const newNotification: Notification = {
      ...notificationData,
      id: newId,
      isRead: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    notifications.push(newNotification);
    await persistAllData();
    return newNotification;
  },

  async markNotificationAsRead(notificationId: string): Promise<Notification | null> {
    const notification = notifications.find(n => n.id === notificationId);
    if (notification) {
      notification.isRead = true;
      notification.updatedAt = new Date();
      await persistAllData();
    }
    return notification || null;
  },

  async updateNotificationReadStatus(
    notificationId: string,
    isRead: boolean
  ): Promise<Notification | null> {
    const notification = notifications.find((item) => item.id === notificationId);
    if (notification) {
      notification.isRead = isRead;
      notification.updatedAt = new Date();
      await persistAllData();
    }
    return notification || null;
  },

  // 发送场次取消通知给所有相关用户
  async sendScreeningCancelledNotification(screeningId: string, cinemaName: string, movieTitle: string): Promise<void> {
    // 获取该场次的所有订单（排除已完成订单和已退款订单）
    const screeningOrders = orders.filter(order => 
      order.screeningId === screeningId && 
      order.status !== 'cancelled' && 
      order.status !== 'completed' &&
      order.status !== 'refunded'  // 排除已退款的订单，避免重复通知
    );

    // 为每个用户发送通知
    for (const order of screeningOrders) {
      await this.createNotification({
        userId: order.userId,
        type: 'screening_cancelled',
        title: '场次取消通知',
        message: `您在${cinemaName}预订的电影《${movieTitle}》场次已取消，系统将自动为您退款。`,
        relatedOrderId: order.id,
        relatedScreeningId: screeningId,
        isRead: false,
      });
    }

    debugLog(`场次取消通知发送完成：通知 ${screeningOrders.length} 个用户，跳过已完成订单`);
  },

  // 发送退款处理通知
  async sendRefundProcessedNotification(orderId: string, refundAmount: number, reason?: string, refundFee?: number, feeDescription?: string): Promise<void> {
    const order = orders.find(o => o.id === orderId);
    if (order) {
      let message = '';
      
      if (refundFee && refundFee > 0 && feeDescription) {
        // 有手续费的情况
        message = `您的订单退款${refundAmount}元已处理完成（${reason}），原订单金额${order.totalPrice}元，扣除手续费${refundFee}元（${feeDescription}），款项已退还到您的账户余额中。`;
      } else {
        // 无手续费的情况
        message = reason 
          ? `您的订单退款${refundAmount}元已处理完成（${reason}），款项已退还到您的账户余额中。`
          : `您的订单退款${refundAmount}元已处理完成，款项已退还到您的账户余额中。`;
      }
      
      await this.createNotification({
        userId: order.userId,
        type: 'refund_processed',
        title: '退款处理完成',
        message,
        relatedOrderId: orderId,
        isRead: false,
      });
    }
  },
};

type AsyncMethod = (...args: unknown[]) => Promise<unknown>;

const isAsyncMethod = (value: unknown): value is AsyncMethod =>
  typeof value === 'function' && value.constructor.name === 'AsyncFunction';

export const api = new Proxy(apiCore, {
  get(target, prop, receiver) {
    const original = Reflect.get(target, prop, receiver);
    if (!isAsyncMethod(original)) {
      return original;
    }

    return async (...args: unknown[]) => {
      await ensureInitialized();
      return original.apply(api, args);
    };
  },
}) as typeof apiCore;

export {
  users,
  actors,
  movies,
  cinemas,
  screenings,
  seats,
  orders,
  notifications,
  reviews,
  reviewReplies,
  movieWatchStatuses,
  recommendationFeedbacks,
};
















