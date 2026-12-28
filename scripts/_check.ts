import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";
const p = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL }) });
(async()=>{
 console.log(await p.$queryRawUnsafe(`select count(*)::int staff, count(*) filter (where s.phone like '+237 600 02 %')::int fictifs, count(distinct s.phone) filter (where s.phone like '+237 600 02 %')::int distincts, min(s.phone) filter (where s.phone like '+237 600 02 %') a, max(s.phone) filter (where s.phone like '+237 600 02 %') b, count(*) filter (where s.phone is not null and s.phone not like '+237 600 02 %')::int autres, md5(string_agg(s.id||s.phone, ',' order by s.id) filter (where s.phone not like '+237 600 02 %')) empreinte_autres, count(*) filter (where u.role='enseignant' and s.phone is null)::int profs_sans from "Staff" s left join "User" u on u."staffId"=s.id`));
 await p.$disconnect();
})();
