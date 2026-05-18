import { NextRequest, NextResponse } from 'next/server';
import { api } from '@/lib/data';
import { getAuthenticatedUser } from '@/lib/serverAuth';

const isDev = process.env.NODE_ENV !== 'production';
const debugLog = (...args: unknown[]) => {
  if (isDev) {
    console.log(...args);
  }
};

export async function POST(request: NextRequest) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    if (currentUser.role !== 'cinema') {
      return NextResponse.json({ error: '仅影院账号可提交认证信息' }, { status: 403 });
    }

    const body = (await request.json()) as {
      realName?: string;
      idCardNumber?: string;
      phoneNumber?: string;
      idCardFrontUrl?: string;
      idCardBackUrl?: string;
      businessLicenseUrl?: string;
    };

    const userId = currentUser.id;
    const realName = body.realName || '';
    const idCardNumber = body.idCardNumber || '';
    const phoneNumber = body.phoneNumber || '';
    const idCardFrontUrl = body.idCardFrontUrl;
    const idCardBackUrl = body.idCardBackUrl;
    const businessLicenseUrl = body.businessLicenseUrl;

    if (!realName || !idCardNumber || !phoneNumber) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const existingCinema = await api.getCinemaByUserId(userId);

    if (!existingCinema && (!idCardFrontUrl || !idCardBackUrl || !businessLicenseUrl)) {
      return NextResponse.json(
        { error: '首次认证必须上传所有证件' },
        { status: 400 }
      );
    }

    let newVerificationStatus: 'pending' | 'approved' | 'rejected';
    if (!existingCinema) {
      newVerificationStatus = 'pending';
    } else if (existingCinema.verificationStatus === 'approved') {
      newVerificationStatus = 'approved';
    } else {
      newVerificationStatus = 'pending';
    }

    const hasChanges =
      !!idCardFrontUrl ||
      !!idCardBackUrl ||
      !!businessLicenseUrl ||
      existingCinema?.verificationData?.realName !== realName ||
      existingCinema?.verificationData?.idCardNumber !== idCardNumber ||
      existingCinema?.verificationData?.phoneNumber !== phoneNumber;

    const cinemaData = {
      userId,
      name: existingCinema?.name || '',
      address: existingCinema?.address || '',
      phone: phoneNumber,
      description: existingCinema?.description || '',
      totalScreens: existingCinema?.totalScreens || 1,
      avatarUrl: existingCinema?.avatarUrl || '',
      verificationStatus: newVerificationStatus,
      verificationData: {
        realName,
        idCardNumber,
        idCardFrontUrl: idCardFrontUrl || existingCinema?.verificationData?.idCardFrontUrl || '',
        idCardBackUrl: idCardBackUrl || existingCinema?.verificationData?.idCardBackUrl || '',
        businessLicenseUrl:
          businessLicenseUrl || existingCinema?.verificationData?.businessLicenseUrl || '',
        phoneNumber,
        rejectionReason:
          newVerificationStatus !== 'approved'
            ? existingCinema?.verificationData?.rejectionReason
            : undefined,
      },
    };

    debugLog('影院认证状态处理', {
      userId,
      oldStatus: existingCinema?.verificationStatus,
      newStatus: newVerificationStatus,
      hasChanges,
    });

    let cinema;
    if (existingCinema) {
      const mergedVerificationData = {
        ...existingCinema.verificationData,
        ...cinemaData.verificationData,
        idCardFrontUrl: idCardFrontUrl || existingCinema.verificationData?.idCardFrontUrl || '',
        idCardBackUrl: idCardBackUrl || existingCinema.verificationData?.idCardBackUrl || '',
        businessLicenseUrl:
          businessLicenseUrl || existingCinema.verificationData?.businessLicenseUrl || '',
        rejectionReason:
          cinemaData.verificationData.rejectionReason ||
          existingCinema.verificationData?.rejectionReason,
      };

      cinema = await api.updateCinema(existingCinema.id, {
        ...cinemaData,
        verificationData: mergedVerificationData,
      });

      if (!cinema) {
        return NextResponse.json({ error: '影院不存在' }, { status: 404 });
      }

      debugLog('更新影院认证信息', {
        cinemaId: cinema.id,
        userId,
        status: cinema.verificationStatus,
      });
    } else {
      cinema = await api.createCinema(cinemaData);
      debugLog('创建新影院认证信息', {
        cinemaId: cinema.id,
        userId,
        status: cinema.verificationStatus,
      });
    }

    return NextResponse.json({
      success: true,
      message: '认证信息提交成功，等待审核',
      cinema,
    });
  } catch (error) {
    console.error('影院认证提交失败:', error);
    return NextResponse.json({ error: '认证信息提交失败' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const currentUser = await getAuthenticatedUser(request);
    if (!currentUser) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const userId = (searchParams.get('userId') || '').trim();

    if (currentUser.role === 'admin' && userId) {
      const cinema = await api.getCinemaByUserId(userId);
      return NextResponse.json({ success: true, cinema });
    }

    if (currentUser.role !== 'cinema') {
      return NextResponse.json({ error: '无权访问' }, { status: 403 });
    }

    const cinema = await api.getCinemaByUserId(currentUser.id);

    debugLog('获取影院认证信息', {
      userId: currentUser.id,
      cinemaId: cinema?.id,
      status: cinema?.verificationStatus,
    });

    return NextResponse.json({
      success: true,
      cinema,
    });
  } catch (error) {
    console.error('获取影院认证状态失败:', error);
    return NextResponse.json({ error: '获取认证状态失败' }, { status: 500 });
  }
}
