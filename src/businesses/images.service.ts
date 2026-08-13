import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash } from 'crypto';
import { BusinessImage } from './entities/business-image.entity';
import { BusinessesService } from './businesses.service';

const MAX_IMAGES = 8;

@Injectable()
export class ImagesService {
  constructor(
    @InjectRepository(BusinessImage)
    private readonly repo: Repository<BusinessImage>,
    private readonly businesses: BusinessesService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Signature d'upload direct : le front upload vers Cloudinary sans passer
   * les fichiers par notre API. https://cloudinary.com/documentation/upload_images#generating_authentication_signatures
   */
  async getUploadSignature(sellerId: string, businessId: string, asAdmin = false) {
    await this.businesses.findOwned(sellerId, businessId, asAdmin);

    const cloudName = this.config.get<string>('cloudinary.cloudName');
    const apiKey = this.config.get<string>('cloudinary.apiKey');
    const apiSecret = this.config.get<string>('cloudinary.apiSecret');
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException({
        code: 'CLOUDINARY_NOT_CONFIGURED',
        message: 'Image upload is not configured (missing Cloudinary credentials)',
      });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `afriqueexit/businesses/${businessId}`;
    // Paramètres signés, triés par ordre alphabétique
    const toSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash('sha1').update(toSign).digest('hex');

    return {
      cloudName,
      apiKey,
      timestamp,
      folder,
      signature,
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    };
  }

  async attach(sellerId: string, businessId: string, url: string, asAdmin = false) {
    await this.businesses.findOwned(sellerId, businessId, asAdmin);

    if (!/^https:\/\/res\.cloudinary\.com\//.test(url)) {
      throw new BadRequestException({
        code: 'INVALID_IMAGE_URL',
        message: 'URL must be a Cloudinary URL',
      });
    }

    const count = await this.repo.countBy({ businessId });
    if (count >= MAX_IMAGES) {
      throw new BadRequestException({
        code: 'TOO_MANY_IMAGES',
        message: `Maximum ${MAX_IMAGES} images per listing`,
      });
    }

    const image = await this.repo.save(
      this.repo.create({
        businessId,
        url,
        position: count,
        isPrimary: count === 0, // La première devient l'image principale
      }),
    );
    return image;
  }

  async detach(sellerId: string, businessId: string, imageId: string, asAdmin = false) {
    await this.businesses.findOwned(sellerId, businessId, asAdmin);
    const image = await this.repo.findOneBy({ id: imageId, businessId });
    if (!image) {
      throw new NotFoundException({ code: 'IMAGE_NOT_FOUND', message: 'Image not found' });
    }
    await this.repo.remove(image);
    // Recompacter les positions et garantir une image principale
    const remaining = await this.repo.find({
      where: { businessId },
      order: { position: 'ASC' },
    });
    for (let i = 0; i < remaining.length; i++) {
      remaining[i].position = i;
      if (image.isPrimary) remaining[i].isPrimary = i === 0;
    }
    await this.repo.save(remaining);
    return { deleted: true };
  }

  async reorder(sellerId: string, businessId: string, orderedIds: string[], asAdmin = false) {
    await this.businesses.findOwned(sellerId, businessId, asAdmin);
    const images = await this.repo.findBy({ businessId });
    if (
      images.length !== orderedIds.length ||
      !images.every((img) => orderedIds.includes(img.id))
    ) {
      throw new BadRequestException({
        code: 'INVALID_ORDER',
        message: 'orderedIds must contain exactly all image ids of this listing',
      });
    }
    for (const img of images) {
      img.position = orderedIds.indexOf(img.id);
    }
    await this.repo.save(images);
    return this.repo.find({ where: { businessId }, order: { position: 'ASC' } });
  }

  async setPrimary(sellerId: string, businessId: string, imageId: string, asAdmin = false) {
    await this.businesses.findOwned(sellerId, businessId, asAdmin);
    const image = await this.repo.findOneBy({ id: imageId, businessId });
    if (!image) {
      throw new NotFoundException({ code: 'IMAGE_NOT_FOUND', message: 'Image not found' });
    }
    await this.repo.update({ businessId }, { isPrimary: false });
    await this.repo.update({ id: imageId }, { isPrimary: true });
    return this.repo.find({ where: { businessId }, order: { position: 'ASC' } });
  }
}
