export interface User {
  id: string;
  account?: string;
  username: string;
  email: string;
  password: string;
  role: 'admin' | 'customer' | 'cinema';
  status?: 'active' | 'deactivated';
  phone?: string;
  balance: number;
  avatarUrl?: string;
  deactivatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface Movie {
  id: string;
  title: string;
  description: string;
  actors: Actor[];
  director: string;
  duration: number;
  genre: string;
  releaseDate: string;
  posterUrl: string;
  trailerUrl: string;
  rating: number;
  webRating?: number;
  userRating?: number | null;
  userRatingCount?: number;
  boxOffice?: number;
  status: 'now_playing' | 'coming_soon';
  createdAt: Date;
  updatedAt: Date;
}

export interface Actor {
  id: string;
  name: string;
  avatarUrl?: string;
  bio?: string;
}

export interface Cinema {
  id: string;
  userId: string;
  name: string;
  address: string;
  phone: string;
  description: string;
  totalScreens: number;
  avatarUrl?: string;
  verificationStatus: 'pending' | 'approved' | 'rejected';
  verificationData?: {
    realName: string;
    idCardNumber: string;
    idCardFrontUrl: string;
    idCardBackUrl: string;
    businessLicenseUrl: string;
    phoneNumber?: string;
    rejectionReason?: string;
  };
  user?: User;
  createdAt: Date;
  updatedAt: Date;
}

export interface Screening {
  id: string;
  movieId: string;
  cinemaId: string;
  screenNumber: number;
  startTime: Date;
  price: number;
  availableSeats: number;
  totalSeats: number;
  status: 'scheduled' | 'cancelled';
  createdAt: Date;
  updatedAt: Date;
}

export interface Seat {
  id: string;
  cinemaId: string;
  screenNumber: number;
  row: string;
  number: number;
  type: 'regular' | 'vip';
  status: 'available' | 'occupied' | 'maintenance';
}

export interface Order {
  id: string;
  userId: string;
  screeningId: string;
  seats: Seat[];
  totalPrice: number;
  status: 'pending' | 'paid' | 'cancelled' | 'ticket_collected' | 'refunded' | 'completed';
  paymentMethod?: string;
  refundReason?: string;
  refundTime?: Date;
  refundFee?: number;
  refundFeeDescription?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Notification {
  id: string;
  userId: string;
  type: 'screening_cancelled' | 'refund_processed' | 'order_confirmed' | 'ticket_reminder';
  title: string;
  message: string;
  relatedOrderId?: string;
  relatedScreeningId?: string;
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Review {
  id: string;
  movieId: string;
  userId: string;
  rating?: number | null;
  content: string;
  isSpoiler: boolean;
  likes: number;
  likedUserIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ReviewReply {
  id: string;
  reviewId: string;
  userId: string;
  content: string;
  replyToUserId?: string;
  replyToReplyId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type MovieWatchStatusType = 'want' | 'watched';

export interface MovieWatchStatus {
  id: string;
  userId: string;
  movieId: string;
  status: MovieWatchStatusType;
  createdAt: Date;
  updatedAt: Date;
}

export type RecommendationFeedbackType = 'not_interested' | 'less_like_this';

export interface RecommendationFeedback {
  id: string;
  userId: string;
  movieId: string;
  type: RecommendationFeedbackType;
  createdAt: Date;
  updatedAt: Date;
}
