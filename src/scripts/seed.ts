import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import dataSource from '../data-source';
import { User, UserRole, UserLanguage } from '../users/user.entity';
import { Business, BusinessSector, BusinessType, BusinessStatus } from '../businesses/entities/business.entity';
import { BusinessImage } from '../businesses/entities/business-image.entity';
import * as fs from 'fs';

async function main() {
  await dataSource.initialize();
  const userRepo = dataSource.getRepository(User);
  const businessRepo = dataSource.getRepository(Business);
  const businessImageRepo = dataSource.getRepository(BusinessImage);

  const passwordHash = await bcrypt.hash('11111111', 12);

  const urlsPath = 'c:\\Users\\Mvsqu3\\Desktop\\Afriqueexit\\valide_cloudinary_url.txt';
  const urlsText = fs.readFileSync(urlsPath, 'utf8');
  const allUrls = urlsText.split('\n').map(l => l.trim()).filter(l => l.length > 0);

  if (allUrls.length === 0) {
    console.error('Aucune URL trouvée dans le fichier texte.');
    process.exit(1);
  }

  console.log('--- Création de 3 Acheteurs ---');
  for (let i = 1; i <= 3; i++) {
    const email = `acheteur${i}@afriqueexit.com`;
    const user = userRepo.create({
      email,
      phone: `+2250000000${i}`,
      passwordHash,
      role: UserRole.BUYER,
      firstName: 'Acheteur',
      lastName: `${i}`,
      country: 'CI',
      language: UserLanguage.FR,
      isVerified: true,
    });
    const existing = await userRepo.findOneBy({ email });
    if (!existing) {
      await userRepo.save(user);
      console.log(`Créé : ${user.email}`);
    } else {
      console.log(`Ignoré (existe déjà) : ${user.email}`);
    }
  }

  console.log('--- Création de 4 Vendeurs et Commerces ---');
  for (let i = 1; i <= 4; i++) {
    const email = `vendeur${i}@afriqueexit.com`;
    let user = await userRepo.findOneBy({ email });
    if (!user) {
      user = userRepo.create({
        email,
        phone: `+22501000000${i}`,
        passwordHash,
        role: UserRole.SELLER,
        firstName: 'Vendeur',
        lastName: `${i}`,
        country: 'CI',
        language: UserLanguage.FR,
        isVerified: true,
      });
      await userRepo.save(user);
      console.log(`Vendeur créé : ${user.email}`);
    } else {
      console.log(`Vendeur ignoré (existe déjà) : ${user.email}`);
    }

    // Vérifier si un business existe pour ce vendeur
    let business = await businessRepo.findOneBy({ sellerId: user.id });
    if (!business) {
      business = businessRepo.create({
        sellerId: user.id,
        title: `Boutique du Vendeur ${i}`,
        description: `Description de la superbe boutique du Vendeur ${i}`,
        country: 'CI',
        city: 'Abidjan',
        sector: BusinessSector.COMMERCE,
        businessType: BusinessType.PHYSICAL,
        foundedYear: 2020 + i,
        employees: i * 2,
        annualRevenue: 1000000 * i,
        netProfit: 200000 * i,
        askingPrice: 5000000 * i,
        reasonForSale: 'Expansion',
        status: BusinessStatus.PUBLISHED,
        isPremium: false,
        needsReview: false,
        publishedAt: new Date(),
      });
      await businessRepo.save(business);
      console.log(`Commerce créé : ${business.title}`);

      // Ajouter entre 1 et 4 images
      const numImages = Math.floor(Math.random() * 4) + 1;
      const shuffledUrls = [...allUrls].sort(() => 0.5 - Math.random());
      const selectedUrls = shuffledUrls.slice(0, numImages);

      for (let j = 0; j < selectedUrls.length; j++) {
        const image = businessImageRepo.create({
          businessId: business.id,
          url: selectedUrls[j],
          position: j,
          isPrimary: j === 0,
        });
        await businessImageRepo.save(image);
      }
      console.log(`${numImages} image(s) attachée(s) au commerce : ${business.title}`);
    } else {
      console.log(`Le commerce existe déjà pour : ${user.email}`);
    }
  }

  await dataSource.destroy();
  console.log('Seed complété avec succès !');
}

void main();
