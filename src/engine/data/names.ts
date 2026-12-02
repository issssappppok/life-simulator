// Culture-specific name pools used to generate believable NPCs.

interface NamePool { male: string[]; female: string[]; last: string[]; }

const split = (s: string) => s.trim().split(/\s*,\s*/);

export const NAME_POOLS: Record<string, NamePool> = {
  anglo: {
    male: split('James, Oliver, Liam, Noah, William, Jack, Henry, Lucas, Ethan, Mason, Logan, Daniel, Samuel, Ryan, Nathan, Owen, Caleb, Connor, Dylan, Thomas, Harry, George, Charlie, Leo, Isaac, Aaron, Max, Adam, Luke, Michael, David, Christopher, Matthew, Andrew, Joshua, Ben, Sean, Patrick, Finn, Evan'),
    female: split('Olivia, Emma, Charlotte, Amelia, Sophia, Isla, Ava, Mia, Grace, Lily, Chloe, Ella, Harper, Emily, Abigail, Zoe, Hannah, Lucy, Ruby, Freya, Evie, Poppy, Sarah, Jessica, Megan, Rachel, Laura, Kate, Holly, Erin, Niamh, Aoife, Madison, Avery, Riley, Nora, Hazel, Violet, Stella, Claire'),
    last: split('Smith, Johnson, Williams, Brown, Jones, Miller, Davis, Wilson, Taylor, Anderson, Thomas, Moore, Martin, Jackson, Thompson, White, Harris, Clark, Lewis, Walker, Hall, Young, King, Wright, Scott, Green, Baker, Adams, Nelson, Hill, Campbell, Mitchell, Roberts, Carter, Murphy, Kelly, Walsh, O’Brien, Byrne, Evans, Hughes, Cooper, Ward, Bennett, Reed, Parker'),
  },
  french: {
    male: split('Lucas, Louis, Gabriel, Léo, Hugo, Arthur, Jules, Raphaël, Adam, Nathan, Théo, Mathis, Tom, Paul, Antoine, Julien, Nicolas, Pierre, Thomas, Maxime, Baptiste, Romain, Quentin, Clément, Olivier, Étienne, Vincent, Sébastien, Mathieu, Yanis'),
    female: split('Emma, Louise, Jade, Alice, Chloé, Léa, Manon, Camille, Inès, Lina, Juliette, Zoé, Clara, Léna, Sarah, Margaux, Charlotte, Anaïs, Pauline, Mathilde, Élise, Océane, Amandine, Claire, Sophie, Marion, Lucie, Céline, Aurélie, Noémie'),
    last: split('Martin, Bernard, Dubois, Thomas, Robert, Richard, Petit, Durand, Leroy, Moreau, Simon, Laurent, Lefebvre, Michel, Garcia, David, Bertrand, Roux, Vincent, Fournier, Morel, Girard, André, Mercier, Dupont, Lambert, Bonnet, François, Martinez, Legrand, Fontaine, Rousseau, Blanc, Chevalier'),
  },
  german: {
    male: split('Lukas, Leon, Finn, Jonas, Paul, Elias, Felix, Maximilian, Ben, Noah, Luis, Moritz, Jakob, Tim, Jan, Niklas, Tobias, Florian, Sebastian, Matthias, Stefan, Andreas, Michael, Daniel, Alexander, Johannes, Philipp, Julian, Fabian, Simon'),
    female: split('Mia, Emma, Hannah, Sophia, Lena, Lea, Anna, Marie, Laura, Lina, Clara, Lara, Sarah, Julia, Johanna, Katharina, Charlotte, Paula, Greta, Ida, Franziska, Sabine, Nina, Lisa, Jana, Carina, Melanie, Stefanie, Theresa, Amelie'),
    last: split('Müller, Schmidt, Schneider, Fischer, Weber, Meyer, Wagner, Becker, Schulz, Hoffmann, Schäfer, Koch, Bauer, Richter, Klein, Wolf, Schröder, Neumann, Schwarz, Zimmermann, Braun, Krüger, Hofmann, Hartmann, Lange, Schmitt, Werner, Krause, Meier, Lehmann, Huber, Keller, Frei, Brunner'),
  },
  dutch: {
    male: split('Daan, Sem, Lucas, Levi, Finn, Milan, Bram, Thijs, Jesse, Lars, Ruben, Stijn, Thomas, Tim, Niels, Jeroen, Pieter, Joost, Wouter, Sander, Bas, Koen, Maarten, Hidde, Floris'),
    female: split('Emma, Julia, Tess, Sophie, Zoë, Mila, Sara, Fenna, Lotte, Eva, Lisa, Anouk, Femke, Sanne, Iris, Noor, Maud, Floor, Roos, Ilse, Marieke, Esmee, Lieke, Fleur, Nina'),
    last: split('de Jong, Jansen, de Vries, van den Berg, van Dijk, Bakker, Janssen, Visser, Smit, Meijer, de Boer, Mulder, de Groot, Bos, Vos, Peters, Hendriks, van Leeuwen, Dekker, Brouwer, de Wit, Dijkstra, Smits, de Graaf, van der Meer'),
  },
  spanish: {
    male: split('Hugo, Martín, Lucas, Mateo, Leo, Daniel, Alejandro, Pablo, Manuel, Álvaro, Diego, Javier, Carlos, Miguel, Sergio, Adrián, David, Jorge, Luis, Antonio, José, Juan, Santiago, Sebastián, Emiliano, Diego, Fernando, Ricardo, Andrés, Raúl'),
    female: split('Lucía, Sofía, Martina, María, Julia, Paula, Valeria, Emma, Daniela, Carla, Alba, Noa, Sara, Carmen, Laura, Ana, Elena, Marta, Isabel, Andrea, Camila, Valentina, Ximena, Regina, Mariana, Gabriela, Fernanda, Natalia, Rocío, Claudia'),
    last: split('García, Rodríguez, González, Fernández, López, Martínez, Sánchez, Pérez, Gómez, Martín, Jiménez, Ruiz, Hernández, Díaz, Moreno, Álvarez, Muñoz, Romero, Alonso, Gutiérrez, Navarro, Torres, Domínguez, Vázquez, Ramos, Castillo, Flores, Ortiz, Morales, Reyes, Cruz, Mendoza'),
  },
  italian: {
    male: split('Leonardo, Francesco, Alessandro, Lorenzo, Mattia, Andrea, Gabriele, Riccardo, Tommaso, Edoardo, Marco, Luca, Giuseppe, Giovanni, Antonio, Matteo, Davide, Federico, Simone, Stefano, Paolo, Roberto, Fabio, Pietro, Nicola'),
    female: split('Sofia, Giulia, Aurora, Alice, Ginevra, Emma, Giorgia, Greta, Beatrice, Anna, Chiara, Francesca, Sara, Martina, Elena, Valentina, Federica, Alessia, Ilaria, Silvia, Laura, Paola, Elisa, Camilla, Bianca'),
    last: split('Rossi, Russo, Ferrari, Esposito, Bianchi, Romano, Colombo, Ricci, Marino, Greco, Bruno, Gallo, Conti, De Luca, Mancini, Costa, Giordano, Rizzo, Lombardi, Moretti, Barbieri, Fontana, Santoro, Mariani, Rinaldi, Caruso, Ferrara, Galli'),
  },
  swedish: {
    male: split('William, Liam, Noah, Hugo, Lucas, Oliver, Elias, Adam, Axel, Alexander, Erik, Lars, Johan, Anders, Karl, Nils, Gustav, Oskar, Viktor, Emil, Filip, Isak, Linus, Magnus, Henrik'),
    female: split('Alice, Maja, Elsa, Astrid, Wilma, Freja, Ebba, Olivia, Saga, Alma, Linnea, Ingrid, Karin, Sofia, Emma, Klara, Ida, Agnes, Matilda, Sara, Elin, Hanna, Johanna, Frida, Moa'),
    last: split('Andersson, Johansson, Karlsson, Nilsson, Eriksson, Larsson, Olsson, Persson, Svensson, Gustafsson, Pettersson, Jonsson, Jansson, Hansson, Bengtsson, Lindberg, Lindqvist, Lindström, Berg, Axelsson, Sandberg, Holm, Ström, Lund, Nyström'),
  },
  japanese: {
    male: split('Haruto, Yuto, Sota, Yuki, Hayato, Haruki, Ren, Kaito, Riku, Sora, Takumi, Kenji, Hiroshi, Takeshi, Daiki, Shota, Kenta, Ryota, Yusuke, Kazuki, Naoki, Akira, Tatsuya, Makoto, Yuma'),
    female: split('Yui, Hina, Sakura, Aoi, Mei, Rin, Yuna, Akari, Mio, Koharu, Hana, Emi, Yuki, Ayaka, Misaki, Nanami, Haruka, Natsuki, Kana, Mai, Saki, Rina, Yoko, Keiko, Asuka'),
    last: split('Sato, Suzuki, Takahashi, Tanaka, Watanabe, Ito, Yamamoto, Nakamura, Kobayashi, Kato, Yoshida, Yamada, Sasaki, Yamaguchi, Matsumoto, Inoue, Kimura, Hayashi, Shimizu, Yamazaki, Mori, Abe, Ikeda, Hashimoto, Ishikawa'),
  },
  korean: {
    male: split('Min-jun, Seo-jun, Do-yun, Ji-ho, Ha-jun, Ju-won, Ji-hoon, Hyun-woo, Jun-seo, Woo-jin, Sung-min, Dong-hyun, Jae-won, Tae-yang, Young-ho, Sang-woo, Jin-woo, Kyung-soo, Seung-hyun, Min-ho'),
    female: split('Seo-yeon, Ji-woo, Seo-yun, Ha-eun, Min-seo, Ji-yu, Su-ah, Ye-eun, Chae-won, Ji-min, Yu-na, Da-eun, Hye-jin, Soo-jin, Eun-ji, Min-ji, Ji-hye, So-yeon, Ye-jin, Na-yeon'),
    last: split('Kim, Lee, Park, Choi, Jung, Kang, Cho, Yoon, Jang, Lim, Han, Oh, Seo, Shin, Kwon, Hwang, Ahn, Song, Yoo, Hong'),
  },
  portuguese: {
    male: split('Miguel, Arthur, Gael, Heitor, Theo, Davi, Gabriel, Bernardo, Samuel, João, Pedro, Lucas, Rafael, Matheus, Gustavo, Felipe, Thiago, Bruno, Rodrigo, Leonardo, Vinícius, Diego, Caio, André, Eduardo'),
    female: split('Helena, Alice, Laura, Maria, Valentina, Heloísa, Sophia, Manuela, Júlia, Isabela, Beatriz, Luiza, Ana, Mariana, Gabriela, Larissa, Camila, Fernanda, Juliana, Letícia, Bruna, Carolina, Amanda, Rafaela, Lívia'),
    last: split('Silva, Santos, Oliveira, Souza, Rodrigues, Ferreira, Alves, Pereira, Lima, Gomes, Costa, Ribeiro, Martins, Carvalho, Almeida, Lopes, Soares, Fernandes, Vieira, Barbosa, Rocha, Dias, Nascimento, Andrade, Moreira'),
  },
  indian: {
    male: split('Aarav, Vivaan, Aditya, Vihaan, Arjun, Sai, Reyansh, Krishna, Ishaan, Rohan, Rahul, Amit, Vikram, Siddharth, Karan, Nikhil, Rajesh, Sanjay, Anil, Pranav, Harsh, Manish, Varun, Deepak, Kabir'),
    female: split('Aadhya, Ananya, Diya, Saanvi, Pari, Anika, Navya, Myra, Priya, Pooja, Neha, Kavya, Isha, Riya, Shreya, Sneha, Divya, Meera, Lakshmi, Aditi, Tanvi, Nisha, Kiara, Anjali, Sanya'),
    last: split('Sharma, Verma, Gupta, Patel, Singh, Kumar, Reddy, Rao, Iyer, Nair, Mehta, Shah, Joshi, Desai, Kapoor, Malhotra, Chopra, Bose, Banerjee, Mukherjee, Das, Pillai, Menon, Agarwal, Jain'),
  },
  maghreb: {
    male: split('Mohamed, Youssef, Amine, Karim, Mehdi, Rayan, Yacine, Adam, Ilyes, Anis, Sofiane, Bilal, Hamza, Nassim, Walid, Riad, Samir, Farid, Rachid, Khaled, Omar, Ayoub, Idris, Zakaria, Salim, Ismail, Hakim, Nabil, Abdelkader, Mourad'),
    female: split('Amina, Yasmine, Sara, Lina, Ines, Nour, Meriem, Rania, Imane, Salma, Fatima, Khadija, Sabah, Leila, Nadia, Samira, Hanane, Soumia, Asma, Malak, Aya, Dounia, Wissal, Kenza, Lamia, Assia, Djamila, Houda, Zineb, Chaima'),
    last: split('Benali, Haddad, Bouzid, Mansouri, Belkacem, Cherif, Saidi, Amrani, Benmoussa, El Idrissi, Alaoui, Bennani, Tazi, Chraibi, Ouali, Brahimi, Boudiaf, Meziane, Khelifi, Hamidi, Zerrouki, Djebbar, Kaci, Larbi, Rahmani, Heddar, Slimani, Belhadj, Benyahia, Toumi'),
  },
  arabic: {
    male: split('Ahmed, Mohamed, Omar, Ali, Hassan, Mahmoud, Mostafa, Khaled, Youssef, Tarek, Karim, Amr, Sherif, Hany, Ibrahim, Abdullah, Rashid, Saeed, Hamdan, Faisal, Sultan, Majid, Zayed, Nasser, Adel'),
    female: split('Fatima, Mariam, Nour, Salma, Hana, Layla, Yasmin, Aisha, Rana, Dina, Mona, Heba, Reem, Noura, Shaikha, Hessa, Latifa, Amal, Farah, Sara, Huda, Lama, Ghada, Rania, Maha'),
    last: split('Hassan, Mahmoud, Ibrahim, El-Sayed, Abdel-Rahman, Mostafa, Saleh, Farouk, Fahmy, Nasser, Al Mansoori, Al Hashimi, Al Maktoum, Al Nuaimi, Al Suwaidi, Al Shamsi, Al Ketbi, Al Dhaheri, Khalil, Youssef'),
  },
  nigerian: {
    male: split('Chinedu, Emeka, Oluwaseun, Tunde, Femi, Ikenna, Chukwuemeka, Babajide, Adebayo, Obinna, Uche, Ifeanyi, Segun, Kunle, Musa, Ibrahim, Abubakar, Yusuf, Daniel, David, Samuel, Tobi, Kelechi, Nnamdi, Olumide'),
    female: split('Ngozi, Chiamaka, Adaeze, Funmilayo, Folake, Yetunde, Amaka, Chioma, Nkechi, Aisha, Zainab, Fatima, Blessing, Grace, Esther, Temitope, Bukola, Ifeoma, Adaora, Kemi, Tolulope, Oluchi, Halima, Hauwa, Precious'),
    last: split('Okafor, Adeyemi, Okonkwo, Balogun, Eze, Nwosu, Ogunleye, Adebayo, Okeke, Bello, Abubakar, Mohammed, Olawale, Chukwu, Obi, Ibrahim, Afolabi, Onyeka, Ojo, Uche, Danjuma, Lawal, Akande, Nnadi, Oyelaran'),
  },
  southafrican: {
    male: split('Thabo, Sipho, Lwazi, Bongani, Mandla, Kagiso, Tshepo, Lerato, Johan, Pieter, Riaan, Willem, Ethan, Liam, Jayden, Siyabonga, Themba, Musa, Andile, Luyanda, Dylan, Ruan, Neo, Lethabo, Kabelo'),
    female: split('Naledi, Thandiwe, Zanele, Nomvula, Lindiwe, Palesa, Ayanda, Precious, Busisiwe, Refilwe, Anneke, Marike, Elna, Chloé, Megan, Amahle, Lerato, Nandi, Zinhle, Khanyisile, Karabo, Boitumelo, Tshegofatso, Jessica, Kayla'),
    last: split('Nkosi, Dlamini, Ndlovu, Khumalo, Mokoena, Mthembu, Zulu, Botha, van der Merwe, Pretorius, Venter, Naidoo, Pillay, Smith, Mahlangu, Mabaso, Sithole, Mkhize, Ngcobo, Coetzee, du Plessis, Nel, Molefe, Radebe, Maseko'),
  },
  singapore: {
    male: split('Wei Jie, Jun Wei, Ethan, Ryan, Marcus, Darren, Jia Hao, Zhi Hao, Muhammad, Haziq, Arjun, Ravi, Daniel, Joshua, Shawn, Kai Wen, Jayden, Bryan, Aloysius, Irfan'),
    female: split('Hui Min, Xin Yi, Jia Yi, Shi Ting, Rachel, Natalie, Charmaine, Siti, Nurul, Aishah, Priya, Divya, Michelle, Joanne, Wen Qi, Yi Ling, Clara, Sabrina, Amanda, Kayla'),
    last: split('Tan, Lim, Lee, Ng, Ong, Wong, Goh, Chua, Chan, Koh, Teo, Ang, Yeo, Tay, Ho, Rahman, Ismail, Abdullah, Kumar, Pillai'),
  },
  chinese: {
    male: split('Wei, Hao, Jun, Lei, Yang, Jie, Ming, Tao, Chen, Bo, Yu, Hao Ran, Zi Xuan, Yi Chen, Hao Yu, Jun Jie, Zhi Wei, Jian, Qiang, Peng'),
    female: split('Fang, Jing, Li, Mei, Xiu Ying, Yan, Ying, Hui, Xin, Yu Xi, Zi Han, Yi Nuo, Xin Yi, Ruo Xi, Shu Ting, Lan, Qing, Na, Ting, Xia'),
    last: split('Wang, Li, Zhang, Liu, Chen, Yang, Huang, Zhao, Wu, Zhou, Xu, Sun, Ma, Zhu, Hu, Guo, He, Gao, Lin, Luo'),
  },
  turkish: {
    male: split('Yusuf, Eymen, Ömer, Mustafa, Emir, Ahmet, Mehmet, Ali, Can, Burak, Emre, Murat, Kerem, Arda, Cem, Onur, Serkan, Hakan, Tolga, Barış'),
    female: split('Zeynep, Elif, Defne, Ecrin, Eylül, Ayşe, Fatma, Elif Naz, Merve, Büşra, Selin, Deniz, Ceren, Esra, Gizem, Damla, İrem, Seda, Aslı, Derya'),
    last: split('Yılmaz, Kaya, Demir, Şahin, Çelik, Yıldız, Yıldırım, Öztürk, Aydın, Özdemir, Arslan, Doğan, Kılıç, Aslan, Çetin, Kara, Koç, Kurt, Özkan, Şimşek'),
  },
};

export function poolFor(culture: string): NamePool {
  return NAME_POOLS[culture] ?? NAME_POOLS.anglo;
}

export const NONBINARY_NAMES = split('Alex, Sam, Jordan, Taylor, Charlie, Riley, Morgan, Robin, Jamie, Quinn, Avery, Sasha, Noa, Eden, Kai, Rowan, Ash, River, Sky, Ari');
